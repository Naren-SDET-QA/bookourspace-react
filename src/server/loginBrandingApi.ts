import crypto from 'node:crypto';
import type express from 'express';
import {
  LOGIN_BRANDING_DEFAULTS,
  validateLoginBrandingConfig,
  type LoginBrandingConfig,
} from '../lib/loginBranding.ts';
import { LoginBrandingRepository, type Queryable } from './loginBrandingRepository.ts';
import { logSafeError } from './safeLogging.ts';

/**
 * Admin-editable login branding API.
 *
 * - `GET /api/login-branding` is public, returns only the published document
 *   and is cached briefly (the default is always available if anything fails).
 * - `/api/admin/login-branding*` requires a verified active Admin profile; the
 *   server validates and persists the document. Authentication is not touched.
 * - `/upload` validates image type/size/signature and writes to Supabase Storage
 *   with the server secret, returning a public reference (never image bytes and
 *   never the secret).
 */

export const MAX_BRANDING_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const;

export type BrandingImageMime = keyof typeof ALLOWED_IMAGE_TYPES;

export interface BrandingImageUploaderInput {
  actorId: string;
  mimeType: BrandingImageMime;
  extension: string;
  bytes: Buffer;
}

export interface BrandingImageUploadResult {
  url: string;
  objectPath: string;
}

export interface LoginBrandingApiDeps {
  pool?: Queryable;
  projectUrl?: string;
  verifySession?: (req: express.Request) => { userId?: string; role?: string } | null;
  resolveAdmin?: (claims: { userId?: string; role?: string }) => Promise<boolean>;
  uploader?: (input: BrandingImageUploaderInput) => Promise<BrandingImageUploadResult>;
  publicCacheTtlMs?: number;
}

export function detectImageType(bytes: Buffer): BrandingImageMime | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

function safeAdminError(res: express.Response, error: unknown): void {
  const message = error instanceof Error ? error.message : '';
  if (message === 'LOGIN_BRANDING_NOT_MIGRATED') {
    res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_NOT_MIGRATED', message: 'Login branding storage is not available in this deployment.' });
    return;
  }
  if (message === 'LOGIN_BRANDING_UNAVAILABLE') {
    res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' });
    return;
  }
  if (/INVALID|REQUIRED/.test(message)) {
    res.status(400).json({ ok: false, error: 'LOGIN_BRANDING_INVALID' });
    return;
  }
  res.status(500).json({ ok: false, error: 'LOGIN_BRANDING_FAILED' });
}

export function registerLoginBrandingApi(app: express.Express, deps: LoginBrandingApiDeps): void {
  const repository = deps.pool ? new LoginBrandingRepository(deps.pool, deps.projectUrl || '') : null;
  const cacheTtl = Math.max(0, Math.min(deps.publicCacheTtlMs ?? 30_000, 5 * 60_000));
  let cache: { state: Awaited<ReturnType<LoginBrandingRepository['getPublished']>>; expires: number; etag: string } | null = null;

  const defaultState = () => ({
    draft: { ...LOGIN_BRANDING_DEFAULTS },
    published: { ...LOGIN_BRANDING_DEFAULTS },
    meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null },
    source: 'defaults' as const,
  });

  const publicState = async () => {
    if (!repository) return defaultState();
    const now = Date.now();
    if (cache && cache.expires > now) return cache.state;
    try {
      const state = await repository.getPublished();
      const etag = `W/"login-branding-${state.meta.version}-${state.source}"`;
      cache = { state, expires: now + cacheTtl, etag };
      return state;
    } catch (error) {
      logSafeError('login-branding', 'public config', error);
      return defaultState();
    }
  };

  app.get('/api/login-branding', async (_req, res) => {
    const state = await publicState();
    const etag = `W/"login-branding-${state.meta.version}-${state.source}"`;
    res.setHeader('Cache-Control', `public, max-age=${Math.floor(cacheTtl / 1000)}, stale-while-revalidate=120`);
    res.setHeader('ETag', etag);
    res.json({
      ok: true,
      published: state.published,
      // Public response exposes only publication metadata — never draft data or
      // administrator identities.
      meta: {
        version: state.meta.version,
        updatedAt: state.meta.updatedAt,
        publishedAt: state.meta.publishedAt,
        updatedBy: null,
        publishedBy: null,
      },
      source: state.source,
    });
  });

  const requireAdmin = async (req: express.Request): Promise<{ userId: string } | null> => {
    const claims = deps.verifySession?.(req) || null;
    if (!claims?.userId) return null;
    try {
      const allowed = deps.resolveAdmin ? await deps.resolveAdmin(claims) : claims.role === 'admin';
      return allowed ? { userId: String(claims.userId) } : null;
    } catch {
      return null;
    }
  };

  app.get('/api/admin/login-branding', async (req, res) => {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(admin === null ? 403 : 401).json({ ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
      return;
    }
    if (!repository) {
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' });
      return;
    }
    try {
      const state = await repository.getAdminState();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, ...state });
    } catch (error) {
      safeAdminError(res, error);
    }
  });

  app.put('/api/admin/login-branding', async (req, res) => {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
      return;
    }
    if (!repository) {
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' });
      return;
    }
    const validation = validateLoginBrandingConfig(req.body?.config, { projectUrl: deps.projectUrl || '' });
    if (!validation.ok || !validation.config) {
      res.status(400).json({ ok: false, error: 'LOGIN_BRANDING_INVALID', details: validation.errors });
      return;
    }
    try {
      const state = await repository.saveDraft(admin.userId, validation.config);
      cache = null;
      res.json({ ok: true, ...state });
    } catch (error) {
      safeAdminError(res, error);
    }
  });

  app.post('/api/admin/login-branding/publish', async (req, res) => {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
      return;
    }
    if (!repository) {
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' });
      return;
    }
    let config: LoginBrandingConfig | undefined;
    if (req.body?.config !== undefined) {
      const validation = validateLoginBrandingConfig(req.body.config, { projectUrl: deps.projectUrl || '' });
      if (!validation.ok || !validation.config) {
        res.status(400).json({ ok: false, error: 'LOGIN_BRANDING_INVALID', details: validation.errors });
        return;
      }
      config = validation.config;
    }
    try {
      const state = await repository.publish(admin.userId, config);
      cache = null;
      res.json({ ok: true, ...state });
    } catch (error) {
      safeAdminError(res, error);
    }
  });

  app.post('/api/admin/login-branding/restore', async (req, res) => {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
      return;
    }
    if (!repository) {
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_UNAVAILABLE' });
      return;
    }
    try {
      const state = await repository.restoreDefaults(admin.userId);
      cache = null;
      res.json({ ok: true, ...state });
    } catch (error) {
      safeAdminError(res, error);
    }
  });

  app.post('/api/admin/login-branding/upload', async (req, res) => {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
      return;
    }
    if (!deps.uploader) {
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_STORAGE_UNAVAILABLE' });
      return;
    }
    const mimeType = String(req.body?.mimeType || '').toLowerCase() as BrandingImageMime;
    if (!(mimeType in ALLOWED_IMAGE_TYPES)) {
      res.status(400).json({ ok: false, error: 'UNSUPPORTED_IMAGE_TYPE' });
      return;
    }
    const raw = String(req.body?.base64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!raw || raw.length > Math.ceil(MAX_BRANDING_IMAGE_BYTES * 4 / 3) + 16 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
      res.status(400).json({ ok: false, error: 'INVALID_IMAGE_PAYLOAD' });
      return;
    }
    const bytes = Buffer.from(raw, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_BRANDING_IMAGE_BYTES) {
      res.status(400).json({ ok: false, error: 'IMAGE_TOO_LARGE', maxBytes: MAX_BRANDING_IMAGE_BYTES });
      return;
    }
    const detected = detectImageType(bytes);
    if (!detected || detected !== mimeType) {
      res.status(400).json({ ok: false, error: 'IMAGE_SIGNATURE_MISMATCH' });
      return;
    }
    try {
      const uploaded = await deps.uploader({
        actorId: admin.userId,
        mimeType,
        extension: ALLOWED_IMAGE_TYPES[mimeType],
        bytes,
      });
      res.status(201).json({ ok: true, reference: uploaded });
    } catch (error) {
      logSafeError('login-branding', 'upload', error);
      res.status(503).json({ ok: false, error: 'LOGIN_BRANDING_STORAGE_UNAVAILABLE' });
    }
  });
}

/** Supabase Storage uploader using the server-only secret. */
export function createSupabaseBrandingUploader(options: {
  projectUrl: string;
  secretKey: string;
  bucket?: string;
  fetchImpl?: typeof fetch;
}): (input: BrandingImageUploaderInput) => Promise<BrandingImageUploadResult> {
  const projectUrl = String(options.projectUrl || '').replace(/\/+$/, '');
  const secretKey = String(options.secretKey || '').trim();
  const bucket = String(options.bucket || 'bos-login-branding').replace(/[^a-z0-9_-]/gi, '');
  const fetchImpl = options.fetchImpl || fetch;
  return async (input) => {
    if (!projectUrl || !secretKey) throw new Error('LOGIN_BRANDING_STORAGE_UNAVAILABLE');
    const safeActor = String(input.actorId).replace(/[^A-Za-z0-9-]/g, '');
    if (!safeActor) throw new Error('LOGIN_BRANDING_STORAGE_UNAVAILABLE');
    const objectPath = `login-branding/${safeActor}/${crypto.randomUUID()}.${input.extension}`;
    const response = await fetchImpl(`${projectUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: secretKey,
        ...(secretKey.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${secretKey}` }),
        'content-type': input.mimeType,
        'x-upsert': 'false',
      },
      body: new Uint8Array(input.bytes),
    });
    if (!response.ok) throw new Error('LOGIN_BRANDING_STORAGE_UPLOAD_FAILED');
    return {
      url: `${projectUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath}`,
      objectPath,
    };
  };
}
