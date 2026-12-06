import type express from 'express';
import { logSafeError } from './safeLogging';
import {
  AdvertisementRepository,
  type AdActor,
} from './advertisementRepository';
import {
  AdvertisementError,
  normalizeCity,
  parseExpectedRevision,
  parsePublicSection,
} from './advertisementValidation';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface AdvertisementApiDependencies {
  repository: AdvertisementRepository | null;
  verifySession: (request: express.Request) => {
    userId?: string;
    supabaseUserId?: string;
    role?: string;
  } | null;
  resolveActor: (userId: string) => Promise<AdActor | null>;
}

function actorId(claims: { userId?: string; supabaseUserId?: string } | null): string {
  const candidate = String(claims?.supabaseUserId || claims?.userId || '').trim();
  return UUID.test(candidate) ? candidate : '';
}

function sendError(response: express.Response, error: unknown): void {
  response.setHeader('cache-control', 'no-store');
  if (error instanceof AdvertisementError) {
    response.status(error.status).json({ ok: false, error: error.code, message: error.message });
    return;
  }
  logSafeError('advertisements', 'unexpected', error);
  response.status(503).json({ ok: false, error: 'AD_STORE_UNAVAILABLE' });
}

function requireRepository(repository: AdvertisementRepository | null): AdvertisementRepository {
  if (!repository) throw new AdvertisementError('AD_STORE_UNAVAILABLE', 503);
  return repository;
}

export function registerAdvertisementApi(
  app: express.Express,
  dependencies: AdvertisementApiDependencies,
): void {
  const { repository, verifySession, resolveActor } = dependencies;

  const requireAdmin = async (request: express.Request): Promise<AdActor> => {
    const claims = verifySession(request);
    const id = actorId(claims);
    if (!claims || !id) throw new AdvertisementError('UNAUTHORIZED_SESSION', 401);
    const actor = await resolveActor(id);
    if (!actor) throw new AdvertisementError('ADMIN_REQUIRED', 403);
    return actor;
  };

  app.get('/api/ads', async (request, response) => {
    try {
      const section = parsePublicSection(request.query.section);
      const city = normalizeCity(request.query.city);
      const campaigns = await requireRepository(repository).listPublic({ section, city });
      response.setHeader('cache-control', 'no-store');
      response.json({ ok: true, campaigns });
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get('/api/admin/ads', async (request, response) => {
    try {
      await requireAdmin(request);
      const campaigns = await requireRepository(repository).listAdmin();
      response.setHeader('cache-control', 'no-store');
      response.json({ ok: true, campaigns });
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post('/api/admin/ads', async (request, response) => {
    try {
      const actor = await requireAdmin(request);
      const campaign = await requireRepository(repository).createDraft(actor, request.body || {});
      response.setHeader('cache-control', 'no-store');
      response.json({ ok: true, campaign, revision: campaign.revision });
    } catch (error) {
      sendError(response, error);
    }
  });

  app.patch('/api/admin/ads/:id', async (request, response) => {
    try {
      const actor = await requireAdmin(request);
      const campaign = await requireRepository(repository).updateDraft(
        actor,
        String(request.params.id || ''),
        request.body || {},
      );
      response.setHeader('cache-control', 'no-store');
      response.json({ ok: true, campaign, revision: campaign.revision });
    } catch (error) {
      sendError(response, error);
    }
  });

  const lifecycle = (action: 'publish' | 'pause' | 'archive' | 'restore') =>
    async (request: express.Request, response: express.Response) => {
      try {
        const actor = await requireAdmin(request);
        const expectedRevision = parseExpectedRevision((request.body || {}).expectedRevision);
        const campaign = await requireRepository(repository).transition(
          actor,
          String(request.params.id || ''),
          action,
          expectedRevision,
        );
        response.setHeader('cache-control', 'no-store');
        response.json({ ok: true, campaign, revision: campaign.revision });
      } catch (error) {
        sendError(response, error);
      }
    };

  app.post('/api/admin/ads/:id/publish', lifecycle('publish'));
  app.post('/api/admin/ads/:id/pause', lifecycle('pause'));
  app.post('/api/admin/ads/:id/archive', lifecycle('archive'));
  app.post('/api/admin/ads/:id/restore', lifecycle('restore'));

  app.get('/api/admin/ads/:id/audit', async (request, response) => {
    try {
      const actor = await requireAdmin(request);
      if (actor.role !== 'super_admin') throw new AdvertisementError('SUPER_ADMIN_REQUIRED', 403);
      const events = await requireRepository(repository).listAudit(String(request.params.id || ''));
      response.setHeader('cache-control', 'no-store');
      response.json({ ok: true, events });
    } catch (error) {
      sendError(response, error);
    }
  });
}
