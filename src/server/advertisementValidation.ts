import { isPersistableListingImageSource } from '../lib/media/signedStorageUrl';

export const AD_PLACEMENTS = ['top_spotlight', 'mid_feed_banner', 'category_sponsor', 'footer_promo'] as const;
export const AD_SECTIONS = ['all', 'pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies'] as const;
export const AD_AUDIENCES = ['all_users', 'students_pg', 'event_planners', 'homeowners', 'travelers'] as const;
export const AD_STATUSES = ['draft', 'published', 'paused', 'archived'] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];
export type AdSection = (typeof AD_SECTIONS)[number];
export type AdAudience = (typeof AD_AUDIENCES)[number];
export type AdStatus = (typeof AD_STATUSES)[number];

const ALLOWED_CTA_HOSTS = new Set(['bookourspace.in', 'www.bookourspace.in']);
const ALLOWED_IMAGE_HOSTS = new Set(['images.unsplash.com']);
const INTERNAL_HASH = /^#[a-z][a-z0-9_/-]{0,80}$/i;
const SEARCH_QUERY = /^[a-z0-9][a-z0-9 .,'&-]{0,80}$/i;
const INTERNAL_PATH = /^\/[a-z0-9/_-]{0,120}$/i;

export class AdvertisementError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message = code,
  ) {
    super(message);
    this.name = 'AdvertisementError';
  }
}

function asTrimmed(value: unknown, max: number, field: string): string {
  if (typeof value !== 'string') {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, `${field} is required`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, `${field} is invalid`);
  }
  return trimmed;
}

function optionalTrimmed(value: unknown, max: number, field: string): string | null {
  if (value == null || value === '') return null;
  return asTrimmed(value, max, field);
}

function allowlisted<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!allowed.includes(trimmed as T)) {
    throw new AdvertisementError('TARGETING_INVALID', 422, `${field} is not allowlisted`);
  }
  return trimmed as T;
}

export function normalizeCity(value: unknown): string | null {
  const city = optionalTrimmed(value, 80, 'targetCity');
  return city ? city.toLowerCase() : null;
}

export function validateCtaDestination(value: unknown): string {
  const destination = asTrimmed(value, 512, 'ctaUrlOrQuery');
  const lower = destination.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('http:')) {
    throw new AdvertisementError('CREATIVE_REFERENCE_INVALID', 422, 'CTA destination is not allowed');
  }
  if (INTERNAL_HASH.test(destination) || INTERNAL_PATH.test(destination) || SEARCH_QUERY.test(destination)) {
    return destination;
  }
  try {
    const url = new URL(destination);
    if (url.protocol === 'https:' && ALLOWED_CTA_HOSTS.has(url.hostname.toLowerCase()) && !url.username && !url.password) {
      return destination;
    }
  } catch {
    // fall through
  }
  throw new AdvertisementError('CREATIVE_REFERENCE_INVALID', 422, 'CTA destination is not allowed');
}

export function validateImageRef(value: unknown): string {
  const imageRef = asTrimmed(value, 512, 'imageRef');
  if (imageRef.startsWith('data:') || imageRef.toLowerCase().startsWith('javascript:')) {
    throw new AdvertisementError('CREATIVE_REFERENCE_INVALID', 422, 'Inline or script image references are rejected');
  }
  if (imageRef.startsWith('storage://bos-public-media/') || imageRef.startsWith('/assets/')) {
    if (!isPersistableListingImageSource(imageRef)) {
      throw new AdvertisementError('CREATIVE_REFERENCE_INVALID', 422, 'Image reference is not persistable');
    }
    return imageRef;
  }
  try {
    const url = new URL(imageRef);
    if (
      url.protocol === 'https:'
      && ALLOWED_IMAGE_HOSTS.has(url.hostname.toLowerCase())
      && isPersistableListingImageSource(imageRef)
    ) {
      return imageRef;
    }
  } catch {
    // fall through
  }
  throw new AdvertisementError('CREATIVE_REFERENCE_INVALID', 422, 'Image reference is not allowlisted');
}

export function parseCampaignInstant(value: unknown, field: string, boundary: 'start' | 'end'): Date {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, `${field} is required`);
  }
  const raw = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  if (dateOnly) {
    const start = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) {
      throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, `${field} is not a valid UTC instant`);
    }
    if (boundary === 'end') start.setUTCDate(start.getUTCDate() + 1);
    return start;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, `${field} is not a valid UTC instant`);
  }
  return parsed;
}

export interface CampaignInput {
  campaignName: string;
  advertiserName: string;
  placement: AdPlacement;
  targetSection: AdSection;
  targetCity: string | null;
  targetAudience: AdAudience;
  headline: string;
  subheadline: string;
  ctaText: string;
  ctaUrlOrQuery: string;
  imageRef: string;
  badgeText: string | null;
  startAt: Date;
  endAt: Date;
}

export function parseCampaignInput(body: Record<string, unknown>): CampaignInput {
  const startAt = parseCampaignInstant(body.startAt ?? body.startDate, 'startAt', 'start');
  const endAt = parseCampaignInstant(body.endAt ?? body.endDate, 'endAt', 'end');
  if (!(endAt.getTime() > startAt.getTime())) {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, 'endAt must be after startAt');
  }
  return {
    campaignName: asTrimmed(body.campaignName, 80, 'campaignName'),
    advertiserName: asTrimmed(body.advertiserName, 80, 'advertiserName'),
    placement: allowlisted(body.placement, AD_PLACEMENTS, 'placement'),
    targetSection: allowlisted(body.targetSection, AD_SECTIONS, 'targetSection'),
    targetCity: normalizeCity(body.targetCity),
    targetAudience: allowlisted(body.targetAudience, AD_AUDIENCES, 'targetAudience'),
    headline: asTrimmed(body.headline, 120, 'headline'),
    subheadline: asTrimmed(body.subheadline, 240, 'subheadline'),
    ctaText: asTrimmed(body.ctaText, 40, 'ctaText'),
    ctaUrlOrQuery: validateCtaDestination(body.ctaUrlOrQuery),
    imageRef: validateImageRef(body.imageUrl ?? body.imageRef),
    badgeText: optionalTrimmed(body.badgeText, 40, 'badgeText'),
    startAt,
    endAt,
  };
}

export function parseExpectedRevision(value: unknown): number {
  const revision = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(revision) || revision < 1) {
    throw new AdvertisementError('CAMPAIGN_VALIDATION_FAILED', 422, 'expectedRevision is required');
  }
  return revision;
}

export function parsePublicSection(value: unknown): AdSection | null {
  if (value == null || value === '') return null;
  return allowlisted(value, AD_SECTIONS, 'section');
}

export const LIFECYCLE: Record<string, Partial<Record<AdStatus, AdStatus>>> = {
  publish: { draft: 'published', paused: 'published' },
  pause: { published: 'paused' },
  archive: { draft: 'archived', published: 'archived', paused: 'archived' },
  restore: { archived: 'draft' },
};
