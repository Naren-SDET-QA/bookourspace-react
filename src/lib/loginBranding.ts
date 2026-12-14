/**
 * Admin-managed login branding configuration.
 *
 * Shared by the server (validation + persistence) and the client (published
 * config fetch + Admin preview). Icons/artwork are stored as references only;
 * authentication is intentionally absent from this model.
 */

export type LoginLogoPosition = 'left' | 'center' | 'right';
export type LoginLogoVariant = 'light' | 'dark';

export interface LoginBrandingConfig {
  heading: string;
  subtitle: string;
  tagline: string;
  supportingText: string;
  topArtworkUrl: string;
  skylineUrl: string;
  backgroundImageUrl: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  logoVariant: LoginLogoVariant;
  logoSize: number;
  logoPosition: LoginLogoPosition;
  logoOffsetY: number;
  backgroundColorStart: string;
  backgroundColorMid: string;
  backgroundColorEnd: string;
  buttonColorStart: string;
  buttonColorEnd: string;
  showTopArtwork: boolean;
  showSubtitle: boolean;
  showTagline: boolean;
  showShieldIcon: boolean;
  showSupportingText: boolean;
}

export interface LoginBrandingMeta {
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
}

export interface LoginBrandingState {
  draft: LoginBrandingConfig;
  published: LoginBrandingConfig;
  meta: LoginBrandingMeta;
  source: 'database' | 'defaults';
}

export const LOGIN_BRANDING_DEFAULTS: LoginBrandingConfig = Object.freeze({
  // These preserve the pixel-matched reference screen byte-for-byte.
  heading: 'Login with Mobile Number',
  subtitle: 'Get OTP to continue',
  tagline: 'Book Stays • Venues • Classes • Movies & More',
  supportingText: '',
  topArtworkUrl: '/assets/brand/bos-login-top.webp',
  skylineUrl: '/assets/brand/bos-login-skyline.webp',
  backgroundImageUrl: '',
  logoLightUrl: '',
  logoDarkUrl: '',
  logoVariant: 'light' as LoginLogoVariant,
  logoSize: 55,
  logoPosition: 'center' as LoginLogoPosition,
  logoOffsetY: 16,
  backgroundColorStart: '#eef8ff',
  backgroundColorMid: '#e9f6ff',
  backgroundColorEnd: '#d7ecff',
  buttonColorStart: '#1685ef',
  buttonColorEnd: '#0a5ccc',
  showTopArtwork: true,
  showSubtitle: true,
  showTagline: false,
  showShieldIcon: true,
  showSupportingText: false,
});

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const ASSET_REF = /^\/assets\/brand\/[A-Za-z0-9][A-Za-z0-9._-]{1,120}\.(png|jpe?g|webp|svg)$/i;
const STORAGE_OBJECT = /^\/storage\/v1\/object\/public\/bos-login-branding\/login-branding\/[A-Za-z0-9][A-Za-z0-9/_-]{0,240}\.(png|jpe?g|webp)$/i;

const LIMITS = {
  heading: 80,
  subtitle: 160,
  tagline: 200,
  supportingText: 240,
};

function cleanText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Image references only — never data URLs, javascript URLs or arbitrary hosts. */
export function isSafeBrandingImageRef(ref: unknown, projectUrl = ''): boolean {
  const value = String(ref ?? '').trim();
  if (!value) return true;
  if (value.length > 512) return false;
  if (ASSET_REF.test(value)) return true;
  if (/^https?:\/\//i.test(value)) {
    const base = String(projectUrl || '').trim().replace(/\/+$/, '');
    if (!base) return false;
    const expected = `${base}/storage/v1/object/public/bos-login-branding/login-branding/`;
    if (!value.startsWith(expected)) return false;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return false;
      const suffix = url.pathname.slice(new URL(expected).pathname.length);
      return !suffix.includes('..') && STORAGE_OBJECT.test(url.pathname);
    } catch {
      return false;
    }
  }
  return false;
}

export interface LoginBrandingValidation {
  ok: boolean;
  errors: string[];
  config?: LoginBrandingConfig;
}

/**
 * Strict, bounded validation for Admin edits. Unknown fields are dropped, so a
 * compromised browser cannot inject additional configuration or markup.
 */
export function validateLoginBrandingConfig(
  input: unknown,
  options: { projectUrl?: string } = {},
): LoginBrandingValidation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['INVALID_CONFIG'] };
  }
  const source = input as Record<string, unknown>;
  const errors: string[] = [];
  const projectUrl = options.projectUrl || '';

  const config: LoginBrandingConfig = { ...LOGIN_BRANDING_DEFAULTS };

  const textFields: Array<keyof Pick<LoginBrandingConfig, 'heading' | 'subtitle' | 'tagline' | 'supportingText'>> = [
    'heading', 'subtitle', 'tagline', 'supportingText',
  ];
  for (const field of textFields) {
    if (source[field] === undefined) continue;
    if (typeof source[field] !== 'string') { errors.push(`${field.toUpperCase()}_INVALID`); continue; }
    config[field] = cleanText(source[field], LIMITS[field]);
  }
  if (!config.heading) errors.push('HEADING_REQUIRED');

  const imageFields: Array<keyof Pick<LoginBrandingConfig, 'topArtworkUrl' | 'skylineUrl' | 'backgroundImageUrl' | 'logoLightUrl' | 'logoDarkUrl'>> = [
    'topArtworkUrl', 'skylineUrl', 'backgroundImageUrl', 'logoLightUrl', 'logoDarkUrl',
  ];
  for (const field of imageFields) {
    if (source[field] === undefined) continue;
    const value = String(source[field] ?? '').trim();
    if (!isSafeBrandingImageRef(value, projectUrl)) { errors.push(`${field.toUpperCase()}_INVALID`); continue; }
    config[field] = value;
  }

  if (source.logoVariant !== undefined) {
    if (source.logoVariant !== 'light' && source.logoVariant !== 'dark') errors.push('LOGO_VARIANT_INVALID');
    else config.logoVariant = source.logoVariant;
  }
  if (source.logoPosition !== undefined) {
    if (!['left', 'center', 'right'].includes(String(source.logoPosition))) errors.push('LOGO_POSITION_INVALID');
    else config.logoPosition = source.logoPosition as LoginLogoPosition;
  }
  if (source.logoSize !== undefined) {
    const size = Number(source.logoSize);
    if (!Number.isFinite(size) || size < 20 || size > 70) errors.push('LOGO_SIZE_INVALID');
    else config.logoSize = Math.round(size);
  }
  if (source.logoOffsetY !== undefined) {
    const offset = Number(source.logoOffsetY);
    if (!Number.isFinite(offset) || offset < -40 || offset > 80) errors.push('LOGO_OFFSET_INVALID');
    else config.logoOffsetY = Math.round(offset);
  }

  for (const field of ['backgroundColorStart', 'backgroundColorMid', 'backgroundColorEnd', 'buttonColorStart', 'buttonColorEnd'] as const) {
    if (source[field] === undefined) continue;
    if (!HEX_COLOR.test(String(source[field] ?? ''))) errors.push(`${field.toUpperCase()}_INVALID`);
    else config[field] = String(source[field]).toLowerCase();
  }

  for (const field of ['showTopArtwork', 'showSubtitle', 'showTagline', 'showShieldIcon', 'showSupportingText'] as const) {
    if (source[field] === undefined) continue;
    if (typeof source[field] !== 'boolean') errors.push(`${field.toUpperCase()}_INVALID`);
    else config[field] = source[field];
  }

  return { ok: errors.length === 0, errors, ...(errors.length === 0 ? { config } : {}) };
}

/** Merge a stored/published document over defaults so missing fields are safe. */
export function resolveLoginBrandingConfig(input: unknown, projectUrl = ''): LoginBrandingConfig {
  const validated = validateLoginBrandingConfig(input, { projectUrl });
  if (validated.ok && validated.config) return validated.config;
  return { ...LOGIN_BRANDING_DEFAULTS };
}

export function brandingConfigChanged(a: LoginBrandingConfig, b: LoginBrandingConfig): boolean {
  return (Object.keys(LOGIN_BRANDING_DEFAULTS) as Array<keyof LoginBrandingConfig>)
    .some((key) => a[key] !== b[key]);
}
