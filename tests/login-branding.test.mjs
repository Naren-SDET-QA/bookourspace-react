import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import {
  LOGIN_BRANDING_DEFAULTS,
  isSafeBrandingImageRef,
  resolveLoginBrandingConfig,
  validateLoginBrandingConfig,
} from '../src/lib/loginBranding.ts';
import { LoginBrandingRepository } from '../src/server/loginBrandingRepository.ts';
import { registerLoginBrandingApi, detectImageType } from '../src/server/loginBrandingApi.ts';

function memoryPool() {
  const db = { row: null };
  return {
    db,
    async query(text, params = []) {
      const sql = String(text).replace(/\s+/g, ' ').toLowerCase();
      if (sql.includes('from public.login_branding_config c')) {
        return { rows: db.row ? [db.row] : [] };
      }
      if (sql.startsWith('insert into public.login_branding_config')) {
        const isPublish = sql.includes('published, version');
        if (isPublish) {
          db.row = {
            draft: JSON.parse(String(params[0])),
            published: JSON.parse(String(params[0])),
            version: Number(db.row?.version || 0) + 1,
            updated_at: new Date().toISOString(),
            published_at: new Date().toISOString(),
            updated_by: params[1],
            published_by: params[1],
          };
        } else {
          db.row = {
            ...(db.row || {}),
            draft: JSON.parse(String(params[0])),
            updated_by: params[1],
            updated_at: new Date().toISOString(),
          };
        }
        return { rows: [] };
      }
      if (sql.startsWith('select 1 from public.login_branding_config')) return { rows: [] };
      throw new Error(`UNEXPECTED_SQL: ${text}`);
    },
  };
}

test('branding validation bounds text, colours, logo limits and image references', () => {
  const valid = validateLoginBrandingConfig({
    heading: 'Welcome to BOS',
    subtitle: 'OTP keeps your account safe',
    tagline: 'Stays • Venues',
    backgroundColorStart: '#eef8ff',
    buttonColorStart: '#1685ef',
    buttonColorEnd: '#0a5ccc',
    logoSize: 48,
    logoPosition: 'right',
    logoOffsetY: 24,
    showSubtitle: false,
    showTagline: true,
    topArtworkUrl: '/assets/brand/bos-login-top.webp',
  });
  assert.equal(valid.ok, true, JSON.stringify(valid.errors));
  assert.equal(valid.config.heading, 'Welcome to BOS');
  assert.equal(valid.config.showSubtitle, false);
  assert.equal(valid.config.showTagline, true);

  assert.equal(validateLoginBrandingConfig({ heading: '' }).ok, false);
  assert.equal(validateLoginBrandingConfig({ heading: 'x', logoSize: 500 }).errors.includes('LOGO_SIZE_INVALID'), true);
  assert.equal(validateLoginBrandingConfig({ heading: 'x', buttonColorStart: 'red' }).errors.includes('BUTTONCOLORSTART_INVALID'), true);
  assert.equal(validateLoginBrandingConfig({ heading: 'x', showSubtitle: 'yes' }).errors.includes('SHOWSUBTITLE_INVALID'), true);
  assert.equal(validateLoginBrandingConfig({ heading: 'x', topArtworkUrl: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateLoginBrandingConfig({ heading: 'x', topArtworkUrl: 'https://evil.example/x.png' }).ok, false);
});

test('image reference allowlist accepts defaults and project Storage only', () => {
  assert.equal(isSafeBrandingImageRef(''), true);
  assert.equal(isSafeBrandingImageRef('/assets/brand/bos-login-top.webp'), true);
  assert.equal(isSafeBrandingImageRef('https://proj.supabase.co/storage/v1/object/public/bos-login-branding/login-branding/a/b.png', 'https://proj.supabase.co'), true);
  assert.equal(isSafeBrandingImageRef('https://evil.example/login.png', 'https://proj.supabase.co'), false);
  assert.equal(isSafeBrandingImageRef('data:image/png;base64,AAAA'), false);
  assert.equal(isSafeBrandingImageRef('https://proj.supabase.co/storage/v1/object/public/bos-login-branding/login-branding/../x.png', 'https://proj.supabase.co'), false);
});

test('missing or corrupt configuration falls back to the pixel-matched defaults', () => {
  const fallback = resolveLoginBrandingConfig({ heading: '', logoSize: 999 });
  assert.equal(fallback.heading, LOGIN_BRANDING_DEFAULTS.heading);
  assert.equal(fallback.heading, 'Login with Mobile Number');
});

test('repository saves a draft, publishes and restores defaults', async () => {
  const pool = memoryPool();
  const repo = new LoginBrandingRepository(pool);
  const initial = await repo.getPublished();
  assert.equal(initial.source, 'defaults');
  assert.equal(initial.published.heading, LOGIN_BRANDING_DEFAULTS.heading);

  const draft = { ...LOGIN_BRANDING_DEFAULTS, heading: 'Welcome Back to BOS' };
  const saved = await repo.saveDraft('00000000-0000-4000-8000-000000000001', draft);
  assert.equal(saved.draft.heading, 'Welcome Back to BOS');
  assert.equal(saved.published.heading, LOGIN_BRANDING_DEFAULTS.heading);

  const published = await repo.publish('00000000-0000-4000-8000-000000000001');
  assert.equal(published.published.heading, 'Welcome Back to BOS');
  assert.equal(published.meta.version, 1);

  const restored = await repo.restoreDefaults('00000000-0000-4000-8000-000000000001');
  assert.equal(restored.published.heading, LOGIN_BRANDING_DEFAULTS.heading);
  assert.equal(restored.meta.version, 2);
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);

async function withApi(pool, run, deps = {}) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  registerLoginBrandingApi(app, {
    pool,
    projectUrl: 'https://proj.supabase.co',
    verifySession: (req) => (req.headers.authorization ? { userId: '00000000-0000-4000-8000-000000000001', role: 'admin' } : null),
    resolveAdmin: (claims) => claims?.role === 'admin',
    publicCacheTtlMs: 0,
    ...deps,
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = (path, options = {}) => fetch(`${origin}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  try { await run(origin, call); } finally { await new Promise((resolve) => server.close(resolve)); }
}

test('admin API enforces authorization and validates configuration', async () => {
  const pool = memoryPool();
  await withApi(pool, async (_origin, call) => {
    const anon = await call('/api/admin/login-branding');
    assert.equal(anon.status, 403);

    const auth = { Authorization: 'Bearer test' };
    const invalid = await call('/api/admin/login-branding', {
      method: 'PUT', headers: auth,
      body: JSON.stringify({ config: { heading: '', topArtworkUrl: 'data:image/png;base64,AAA' } }),
    });
    assert.equal(invalid.status, 400);

    const saved = await call('/api/admin/login-branding', {
      method: 'PUT', headers: auth,
      body: JSON.stringify({ config: { ...LOGIN_BRANDING_DEFAULTS, heading: 'Welcome Back' } }),
    });
    assert.equal(saved.status, 200);
    assert.equal((await saved.json()).draft.heading, 'Welcome Back');

    const published = await call('/api/admin/login-branding/publish', { method: 'POST', headers: auth, body: '{}' });
    assert.equal(published.status, 200);
    assert.equal((await published.json()).published.heading, 'Welcome Back');

    const publicConfig = await call('/api/login-branding');
    assert.equal(publicConfig.status, 200);
    const publicBody = await publicConfig.json();
    assert.equal(publicBody.published.heading, 'Welcome Back');
    assert.equal(publicBody.draft, undefined);
    assert.equal(publicBody.meta.updatedBy, null);
    assert.equal(publicBody.meta.publishedBy, null);

    const restored = await call('/api/admin/login-branding/restore', { method: 'POST', headers: auth, body: '{}' });
    assert.equal(restored.status, 200);
    assert.equal((await restored.json()).published.heading, LOGIN_BRANDING_DEFAULTS.heading);
  });
});

test('public config serves the default when the database is unavailable', async () => {
  const broken = { async query() { throw new Error('relation "public.login_branding_config" does not exist'); } };
  await withApi(broken, async (_origin, call) => {
    const response = await call('/api/login-branding');
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.source, 'defaults');
    assert.equal(body.published.heading, LOGIN_BRANDING_DEFAULTS.heading);
  });
});

test('image upload validates type, signature and size and never returns the service key', async () => {
  const pool = memoryPool();
  let uploaded = null;
  const uploader = async (input) => {
    uploaded = input;
    return { url: 'https://proj.supabase.co/storage/v1/object/public/bos-login-branding/login-branding/a/b.png', objectPath: 'login-branding/a/b.png' };
  };
  await withApi(pool, async (_origin, call) => {
    const auth = { Authorization: 'Bearer test' };
    const badType = await call('/api/admin/login-branding/upload', {
      method: 'POST', headers: auth, body: JSON.stringify({ mimeType: 'image/gif', base64: PNG.toString('base64') }),
    });
    assert.equal(badType.status, 400);

    const badSignature = await call('/api/admin/login-branding/upload', {
      method: 'POST', headers: auth, body: JSON.stringify({ mimeType: 'image/png', base64: Buffer.from('not-a-png').toString('base64') }),
    });
    assert.equal(badSignature.status, 400);

    const good = await call('/api/admin/login-branding/upload', {
      method: 'POST', headers: auth, body: JSON.stringify({ mimeType: 'image/png', base64: PNG.toString('base64') }),
    });
    assert.equal(good.status, 201);
    const body = await good.json();
    assert.match(body.reference.url, /\/storage\/v1\/object\/public\/bos-login-branding\/login-branding\//);
    assert.equal(body.reference.url.includes('service_role'), false);
    assert.equal(uploaded.mimeType, 'image/png');
    assert.equal(detectImageType(PNG), 'image/png');
  }, { uploader });
});
