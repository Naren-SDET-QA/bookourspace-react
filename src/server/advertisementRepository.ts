import type { Pool, PoolClient } from 'pg';
import { getSharedPostgresPool } from './postgresPool';
import { assertPostgresConnectionTarget } from './persistencePolicy';
import {
  AdvertisementError,
  LIFECYCLE,
  parseCampaignInput,
  parseExpectedRevision,
  type AdSection,
  type AdStatus,
  type CampaignInput,
} from './advertisementValidation';

export interface AdActor {
  id: string;
  role: 'admin' | 'super_admin';
}

export interface PublicAd {
  id: string;
  placement: string;
  targetSection: string;
  headline: string;
  subheadline: string;
  ctaText: string;
  ctaUrlOrQuery: string;
  imageRef: string;
  badgeText: string | null;
  targetCity: string | null;
}

export interface AdminAd extends PublicAd {
  campaignName: string;
  advertiserName: string;
  targetAudience: string;
  startAt: string;
  endAt: string;
  status: AdStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  archivedAt: string | null;
}

export interface AdminAdAuditEvent {
  id: string;
  campaignId: string;
  actorRole: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  revision: number;
  createdAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function iso(value: unknown): string {
  return new Date(String(value)).toISOString();
}

function mapPublic(row: Record<string, unknown>): PublicAd {
  return {
    id: String(row.id),
    placement: String(row.placement),
    targetSection: String(row.target_section),
    headline: String(row.headline),
    subheadline: String(row.subheadline),
    ctaText: String(row.cta_text),
    ctaUrlOrQuery: String(row.cta_url_or_query),
    imageRef: String(row.image_ref),
    badgeText: row.badge_text == null ? null : String(row.badge_text),
    targetCity: row.target_city == null ? null : String(row.target_city),
  };
}

function mapAdmin(row: Record<string, unknown>): AdminAd {
  return {
    ...mapPublic(row),
    campaignName: String(row.campaign_name),
    advertiserName: String(row.advertiser_name),
    targetAudience: String(row.target_audience),
    startAt: iso(row.start_at),
    endAt: iso(row.end_at),
    status: String(row.status) as AdStatus,
    revision: Number(row.revision),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    publishedAt: row.published_at ? iso(row.published_at) : null,
    archivedAt: row.archived_at ? iso(row.archived_at) : null,
  };
}

export class AdvertisementRepository {
  constructor(private readonly pool: Pool) {}

  static fromEnvironment(env: NodeJS.ProcessEnv = process.env): AdvertisementRepository | null {
    const url = String(env.BOS_LISTINGS_DATABASE_URL || '').trim();
    if (!url) return null;
    assertPostgresConnectionTarget(url, env);
    return new AdvertisementRepository(getSharedPostgresPool(url, env));
  }

  private async withAdsRole<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role bookourspace_ads_server');
      await client.query('set local search_path = public');
      const result = await work(client);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw this.translate(error);
    } finally {
      client.release();
    }
  }

  private translate(error: unknown): AdvertisementError | unknown {
    if (error instanceof AdvertisementError) return error;
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('bookourspace_ads_server') || message.includes('permission denied') || message.includes('ADS_')) {
      return new AdvertisementError('AD_STORE_UNAVAILABLE', 503);
    }
    return new AdvertisementError('AD_STORE_UNAVAILABLE', 503);
  }

  async listPublic(filters: { section?: AdSection | null; city?: string | null }): Promise<PublicAd[]> {
    return this.withAdsRole(async (client) => {
      const section = filters.section && filters.section !== 'all' ? filters.section : null;
      const city = filters.city ? filters.city.toLowerCase() : null;
      const result = await client.query(
        `select id, placement, target_section, headline, subheadline, cta_text,
                cta_url_or_query, image_ref, badge_text, target_city
           from public.ad_campaigns
          where status = 'published'
            and start_at <= now()
            and now() < end_at
            and ($1::text is null or target_section in ('all', $1))
            and ($2::text is null or target_city is null or target_city = $2)
          order by updated_at desc
          limit 20`,
        [section, city],
      );
      return result.rows.map(mapPublic);
    });
  }

  async listAdmin(): Promise<AdminAd[]> {
    return this.withAdsRole(async (client) => {
      const result = await client.query(
        `select * from public.ad_campaigns order by updated_at desc limit 200`,
      );
      return result.rows.map(mapAdmin);
    });
  }

  async listAudit(campaignId: string): Promise<AdminAdAuditEvent[]> {
    if (!UUID.test(campaignId)) throw new AdvertisementError('CAMPAIGN_NOT_FOUND', 404);
    return this.withAdsRole(async (client) => {
      const result = await client.query(
        `select id, campaign_id, actor_role, action, from_status, to_status, revision, created_at
           from public.ad_campaign_audit
          where campaign_id = $1
          order by created_at desc
          limit 100`,
        [campaignId],
      );
      return result.rows.map((row) => ({
        id: String(row.id),
        campaignId: String(row.campaign_id),
        actorRole: String(row.actor_role),
        action: String(row.action),
        fromStatus: row.from_status == null ? null : String(row.from_status),
        toStatus: String(row.to_status),
        revision: Number(row.revision),
        createdAt: iso(row.created_at),
      }));
    });
  }

  async createDraft(actor: AdActor, body: Record<string, unknown>): Promise<AdminAd> {
    const input = parseCampaignInput(body);
    return this.withAdsRole(async (client) => {
      const inserted = await client.query(
        `insert into public.ad_campaigns (
            campaign_name, advertiser_name, placement, target_section, target_city,
            target_audience, headline, subheadline, cta_text, cta_url_or_query,
            image_ref, badge_text, start_at, end_at, status, revision, created_by, updated_by
          ) values (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft',1,$15,$15
          ) returning *`,
        this.rowValues(input, actor.id),
      );
      const campaign = mapAdmin(inserted.rows[0]);
      await this.writeAudit(client, actor, campaign.id, 'create', null, 'draft', 1);
      return campaign;
    });
  }

  async updateDraft(actor: AdActor, id: string, body: Record<string, unknown>): Promise<AdminAd> {
    if (!UUID.test(id)) throw new AdvertisementError('CAMPAIGN_NOT_FOUND', 404);
    const expectedRevision = parseExpectedRevision(body.expectedRevision);
    const input = parseCampaignInput(body);
    return this.withAdsRole(async (client) => {
      const current = await this.lockCampaign(client, id);
      if (current.status !== 'draft' && current.status !== 'paused') {
        throw new AdvertisementError('INVALID_LIFECYCLE_TRANSITION', 409);
      }
      if (Number(current.revision) !== expectedRevision) {
        throw new AdvertisementError('REVISION_CONFLICT', 409);
      }
      const updated = await client.query(
        `update public.ad_campaigns
            set campaign_name=$1, advertiser_name=$2, placement=$3, target_section=$4,
                target_city=$5, target_audience=$6, headline=$7, subheadline=$8,
                cta_text=$9, cta_url_or_query=$10, image_ref=$11, badge_text=$12,
                start_at=$13, end_at=$14, updated_by=$15, updated_at=now(),
                revision = revision + 1
          where id=$16 and revision=$17
          returning *`,
        [...this.rowValues(input, actor.id), id, expectedRevision],
      );
      if (!updated.rows[0]) throw new AdvertisementError('REVISION_CONFLICT', 409);
      const campaign = mapAdmin(updated.rows[0]);
      await this.writeAudit(client, actor, id, 'update', current.status, campaign.status, campaign.revision);
      return campaign;
    });
  }

  async transition(
    actor: AdActor,
    id: string,
    action: 'publish' | 'pause' | 'archive' | 'restore',
    expectedRevision: number,
  ): Promise<AdminAd> {
    if (!UUID.test(id)) throw new AdvertisementError('CAMPAIGN_NOT_FOUND', 404);
    if ((action === 'archive' || action === 'restore') && actor.role !== 'super_admin') {
      throw new AdvertisementError('SUPER_ADMIN_REQUIRED', 403);
    }
    return this.withAdsRole(async (client) => {
      const current = await this.lockCampaign(client, id);
      if (Number(current.revision) !== expectedRevision) {
        throw new AdvertisementError('REVISION_CONFLICT', 409);
      }
      const nextStatus = LIFECYCLE[action]?.[current.status as AdStatus];
      if (!nextStatus) throw new AdvertisementError('INVALID_LIFECYCLE_TRANSITION', 409);
      if (nextStatus === 'published' && new Date(current.end_at).getTime() <= Date.now()) {
        throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, 'Cannot publish a campaign whose window has ended');
      }
      const updated = await client.query(
        `update public.ad_campaigns
            set status = $1,
                revision = revision + 1,
                updated_by = $2,
                updated_at = now(),
                published_at = case when $1 = 'published' then coalesce(published_at, now()) else published_at end,
                archived_at = case when $1 = 'archived' then now() when $1 = 'draft' then null else archived_at end
          where id = $3 and revision = $4
          returning *`,
        [nextStatus, actor.id, id, expectedRevision],
      );
      if (!updated.rows[0]) throw new AdvertisementError('REVISION_CONFLICT', 409);
      const campaign = mapAdmin(updated.rows[0]);
      await this.writeAudit(client, actor, id, action, current.status, nextStatus, campaign.revision);
      return campaign;
    });
  }

  private rowValues(input: CampaignInput, actorId: string) {
    return [
      input.campaignName,
      input.advertiserName,
      input.placement,
      input.targetSection,
      input.targetCity,
      input.targetAudience,
      input.headline,
      input.subheadline,
      input.ctaText,
      input.ctaUrlOrQuery,
      input.imageRef,
      input.badgeText,
      input.startAt.toISOString(),
      input.endAt.toISOString(),
      actorId,
    ];
  }

  private async lockCampaign(client: PoolClient, id: string): Promise<Record<string, any>> {
    const result = await client.query(`select * from public.ad_campaigns where id = $1 for update`, [id]);
    if (!result.rows[0]) throw new AdvertisementError('CAMPAIGN_NOT_FOUND', 404);
    return result.rows[0];
  }

  private async writeAudit(
    client: PoolClient,
    actor: AdActor,
    campaignId: string,
    action: string,
    fromStatus: string | null,
    toStatus: string,
    revision: number,
  ): Promise<void> {
    await client.query(
      `insert into public.ad_campaign_audit
        (campaign_id, actor_id, actor_role, action, from_status, to_status, revision)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [campaignId, actor.id, actor.role, action, fromStatus, toStatus, revision],
    );
  }
}
