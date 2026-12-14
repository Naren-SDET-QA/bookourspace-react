import {
  LOGIN_BRANDING_DEFAULTS,
  resolveLoginBrandingConfig,
  type LoginBrandingConfig,
  type LoginBrandingMeta,
  type LoginBrandingState,
} from './loginBranding.ts';
import { getStoredAuthoritativeSessionToken, SUPABASE_PROJECT_URL } from './supabaseClient.ts';

/**
 * Browser access to the published/Admin login-branding configuration.
 * The published fetch always degrades to the built-in pixel-matched default.
 */

export const BRANDING_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const BRANDING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export class LoginBrandingRequestError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = 'LoginBrandingRequestError';
    this.code = code;
  }
}

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function adminHeaders(): Headers {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  const sessionToken = getStoredAuthoritativeSessionToken();
  if (sessionToken) headers.set('Authorization', `Bearer ${sessionToken}`);
  return headers;
}

export async function fetchPublishedLoginBranding(): Promise<{ config: LoginBrandingConfig; meta: LoginBrandingMeta; source: string }> {
  try {
    const response = await fetch('/api/login-branding', { headers: { Accept: 'application/json' }, cache: 'no-cache' });
    const data = await readJson(response);
    if (!response.ok || !data?.published) {
      return { config: { ...LOGIN_BRANDING_DEFAULTS }, meta: defaultMeta(), source: 'defaults' };
    }
    return {
      config: resolveLoginBrandingConfig(data.published, SUPABASE_PROJECT_URL),
      meta: data.meta || defaultMeta(),
      source: String(data.source || 'database'),
    };
  } catch {
    return { config: { ...LOGIN_BRANDING_DEFAULTS }, meta: defaultMeta(), source: 'defaults' };
  }
}

export function defaultMeta(): LoginBrandingMeta {
  return { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null };
}

export async function fetchLoginBrandingAdmin(): Promise<LoginBrandingState> {
  const response = await fetch('/api/admin/login-branding', { headers: adminHeaders(), cache: 'no-store' });
  const data = await readJson(response);
  if (response.status === 401 || response.status === 403) throw new LoginBrandingRequestError('ADMIN_AUTHORIZATION_REQUIRED');
  if (!response.ok) throw new LoginBrandingRequestError(String(data?.error || 'LOGIN_BRANDING_UNAVAILABLE'));
  return {
    draft: resolveLoginBrandingConfig(data.draft, SUPABASE_PROJECT_URL),
    published: resolveLoginBrandingConfig(data.published, SUPABASE_PROJECT_URL),
    meta: data.meta || defaultMeta(),
    source: data.source === 'database' ? 'database' : 'defaults',
  };
}

export async function saveLoginBrandingDraft(config: LoginBrandingConfig): Promise<LoginBrandingState> {
  const response = await fetch('/api/admin/login-branding', {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify({ config }),
  });
  const data = await readJson(response);
  if (response.status === 401 || response.status === 403) throw new LoginBrandingRequestError('ADMIN_AUTHORIZATION_REQUIRED');
  if (!response.ok) throw new LoginBrandingRequestError(String(data?.error || 'LOGIN_BRANDING_SAVE_FAILED'));
  return {
    draft: resolveLoginBrandingConfig(data.draft, SUPABASE_PROJECT_URL),
    published: resolveLoginBrandingConfig(data.published, SUPABASE_PROJECT_URL),
    meta: data.meta || defaultMeta(),
    source: data.source === 'database' ? 'database' : 'defaults',
  };
}

export async function publishLoginBranding(config?: LoginBrandingConfig): Promise<LoginBrandingState> {
  const response = await fetch('/api/admin/login-branding/publish', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(config ? { config } : {}),
  });
  const data = await readJson(response);
  if (response.status === 401 || response.status === 403) throw new LoginBrandingRequestError('ADMIN_AUTHORIZATION_REQUIRED');
  if (!response.ok) throw new LoginBrandingRequestError(String(data?.error || 'LOGIN_BRANDING_PUBLISH_FAILED'));
  return {
    draft: resolveLoginBrandingConfig(data.draft, SUPABASE_PROJECT_URL),
    published: resolveLoginBrandingConfig(data.published, SUPABASE_PROJECT_URL),
    meta: data.meta || defaultMeta(),
    source: data.source === 'database' ? 'database' : 'defaults',
  };
}

export async function restoreLoginBrandingDefaults(): Promise<LoginBrandingState> {
  const response = await fetch('/api/admin/login-branding/restore', { method: 'POST', headers: adminHeaders(), body: '{}' });
  const data = await readJson(response);
  if (response.status === 401 || response.status === 403) throw new LoginBrandingRequestError('ADMIN_AUTHORIZATION_REQUIRED');
  if (!response.ok) throw new LoginBrandingRequestError(String(data?.error || 'LOGIN_BRANDING_RESTORE_FAILED'));
  return {
    draft: resolveLoginBrandingConfig(data.draft, SUPABASE_PROJECT_URL),
    published: resolveLoginBrandingConfig(data.published, SUPABASE_PROJECT_URL),
    meta: data.meta || defaultMeta(),
    source: data.source === 'database' ? 'database' : 'defaults',
  };
}

export async function uploadLoginBrandingImage(file: File): Promise<{ url: string; objectPath: string }> {
  if (!BRANDING_IMAGE_TYPES.includes(file.type as (typeof BRANDING_IMAGE_TYPES)[number])) {
    throw new LoginBrandingRequestError('UNSUPPORTED_IMAGE_TYPE');
  }
  if (file.size <= 0 || file.size > BRANDING_IMAGE_MAX_BYTES) {
    throw new LoginBrandingRequestError('IMAGE_TOO_LARGE');
  }
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').replace(/^data:[^;]+;base64,/, ''));
    reader.onerror = () => reject(new LoginBrandingRequestError('IMAGE_READ_FAILED'));
    reader.readAsDataURL(file);
  });
  const response = await fetch('/api/admin/login-branding/upload', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ fileName: file.name, mimeType: file.type, base64 }),
  });
  const data = await readJson(response);
  if (response.status === 401 || response.status === 403) throw new LoginBrandingRequestError('ADMIN_AUTHORIZATION_REQUIRED');
  if (!response.ok || !data?.reference?.url) {
    throw new LoginBrandingRequestError(String(data?.error || 'LOGIN_BRANDING_UPLOAD_FAILED'));
  }
  return { url: String(data.reference.url), objectPath: String(data.reference.objectPath || '') };
}
