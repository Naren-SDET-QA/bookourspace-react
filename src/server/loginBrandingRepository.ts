import {
  LOGIN_BRANDING_DEFAULTS,
  resolveLoginBrandingConfig,
  validateLoginBrandingConfig,
  type LoginBrandingConfig,
  type LoginBrandingMeta,
  type LoginBrandingState,
} from '../lib/loginBranding.ts';

export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

function meta(row: any): LoginBrandingMeta {
  return {
    version: Number(row?.version || 0),
    updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null,
    updatedBy: row?.updated_by_name ? String(row.updated_by_name) : row?.updated_by ? String(row.updated_by) : null,
    publishedAt: row?.published_at ? new Date(row.published_at).toISOString() : null,
    publishedBy: row?.published_by_name ? String(row.published_by_name) : row?.published_by ? String(row.published_by) : null,
  };
}

/**
 * PostgreSQL persistence for the singleton login-branding document.
 *
 * The table stores references only (top artwork / skyline / logo URLs) and a
 * validated JSON document. Every read falls back to the built-in default so a
 * missing migration, database outage or corrupt row can never break login.
 */
export class LoginBrandingRepository {
  private readonly pool: Queryable;

  private readonly projectUrl: string;

  constructor(pool: Queryable, projectUrl = '') {
    this.pool = pool;
    this.projectUrl = projectUrl;
  }

  /** Public, cache-safe state: published document or the pixel-matched default. */
  async getPublished(): Promise<LoginBrandingState> {
    try {
      const result = await this.pool.query(
        `select c.draft, c.published, c.version, c.updated_at, c.published_at,
                c.updated_by, c.published_by,
                updater.full_name as updated_by_name,
                publisher.full_name as published_by_name
           from public.login_branding_config c
           left join public.profiles updater on updater.id = c.updated_by
           left join public.profiles publisher on publisher.id = c.published_by
          where c.id = 'default' limit 1`,
      );
      const row = result.rows[0];
      if (!row) {
        return {
          draft: { ...LOGIN_BRANDING_DEFAULTS },
          published: { ...LOGIN_BRANDING_DEFAULTS },
          meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null },
          source: 'defaults',
        };
      }
      return {
        draft: resolveLoginBrandingConfig(row.draft, this.projectUrl),
        published: resolveLoginBrandingConfig(row.published, this.projectUrl),
        meta: meta(row),
        source: 'database',
      };
    } catch {
      return {
        draft: { ...LOGIN_BRANDING_DEFAULTS },
        published: { ...LOGIN_BRANDING_DEFAULTS },
        meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null },
        source: 'defaults',
      };
    }
  }

  /** Admin view: distinguishes a real database row from the fallback defaults. */
  async getAdminState(): Promise<LoginBrandingState> {
    try {
      const result = await this.pool.query(
        `select c.draft, c.published, c.version, c.updated_at, c.published_at,
                c.updated_by, c.published_by,
                updater.full_name as updated_by_name,
                publisher.full_name as published_by_name
           from public.login_branding_config c
           left join public.profiles updater on updater.id = c.updated_by
           left join public.profiles publisher on publisher.id = c.published_by
          where c.id = 'default' limit 1`,
      );
      const row = result.rows[0];
      if (!row) {
        return {
          draft: { ...LOGIN_BRANDING_DEFAULTS },
          published: { ...LOGIN_BRANDING_DEFAULTS },
          meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null },
          source: 'defaults',
        };
      }
      return {
        draft: resolveLoginBrandingConfig(row.draft, this.projectUrl),
        published: resolveLoginBrandingConfig(row.published, this.projectUrl),
        meta: meta(row),
        source: 'database',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/relation .* does not exist|does not exist/i.test(message)) throw new Error('LOGIN_BRANDING_NOT_MIGRATED');
      throw new Error('LOGIN_BRANDING_UNAVAILABLE');
    }
  }

  async saveDraft(actorId: string, config: LoginBrandingConfig): Promise<LoginBrandingState> {
    const validated = validateLoginBrandingConfig(config, { projectUrl: this.projectUrl });
    if (!validated.ok || !validated.config) throw new Error('LOGIN_BRANDING_INVALID');
    await this.assertWritable();
    await this.pool.query(
      `insert into public.login_branding_config (id, draft, updated_by, updated_at)
       values ('default', $1::jsonb, $2, now())
       on conflict (id) do update
         set draft = excluded.draft, updated_by = excluded.updated_by, updated_at = now()`,
      [JSON.stringify(validated.config), actorId],
    );
    return this.getAdminState();
  }

  async publish(actorId: string, config?: LoginBrandingConfig): Promise<LoginBrandingState> {
    await this.assertWritable();
    const document = config ?? (await this.getAdminState()).draft;
    const validated = validateLoginBrandingConfig(document, { projectUrl: this.projectUrl });
    if (!validated.ok || !validated.config) throw new Error('LOGIN_BRANDING_INVALID');
    await this.pool.query(
      `insert into public.login_branding_config
         (id, draft, published, version, updated_by, updated_at, published_by, published_at)
       values ('default', $1::jsonb, $1::jsonb, 1, $2, now(), $2, now())
       on conflict (id) do update
         set draft = excluded.draft,
             published = excluded.draft,
             version = public.login_branding_config.version + 1,
             updated_by = excluded.updated_by,
             updated_at = now(),
             published_by = excluded.published_by,
             published_at = now()`,
      [JSON.stringify(validated.config), actorId],
    );
    return this.getAdminState();
  }

  async restoreDefaults(actorId: string): Promise<LoginBrandingState> {
    return this.publish(actorId, { ...LOGIN_BRANDING_DEFAULTS });
  }

  private async assertWritable(): Promise<void> {
    try {
      await this.pool.query("select 1 from public.login_branding_config where id = 'default' limit 0");
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/relation .* does not exist|does not exist/i.test(message)) throw new Error('LOGIN_BRANDING_NOT_MIGRATED');
      throw new Error('LOGIN_BRANDING_UNAVAILABLE');
    }
  }
}
