import { sessionHeaders } from './builder/client';
import type { AdminAdCampaign } from '../utils/adminEnterpriseStore';

export interface DurableAdminAd {
  id: string;
  campaignName: string;
  advertiserName: string;
  placement: AdminAdCampaign['placement'];
  targetSection: AdminAdCampaign['targetSection'];
  targetCity: string | null;
  targetAudience: AdminAdCampaign['targetAudience'];
  headline: string;
  subheadline: string;
  ctaText: string;
  ctaUrlOrQuery: string;
  imageRef: string;
  badgeText: string | null;
  startAt: string;
  endAt: string;
  status: 'draft' | 'published' | 'paused' | 'archived';
  revision: number;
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

export function toAdminAdCampaign(ad: DurableAdminAd): AdminAdCampaign {
  return {
    id: ad.id,
    campaignName: ad.campaignName,
    advertiserName: ad.advertiserName,
    placement: ad.placement,
    targetSection: ad.targetSection,
    targetCity: ad.targetCity || '',
    targetAudience: ad.targetAudience,
    headline: ad.headline,
    subheadline: ad.subheadline,
    ctaText: ad.ctaText,
    ctaUrlOrQuery: ad.ctaUrlOrQuery,
    imageUrl: ad.imageRef,
    badgeText: ad.badgeText || 'SPONSORED',
    dailyBudget: 0,
    totalBudget: 0,
    amountSpent: 0,
    startDate: ad.startAt.slice(0, 10),
    endDate: new Date(new Date(ad.endAt).getTime() - 1).toISOString().slice(0, 10),
    impressions: 0,
    clicks: 0,
    status: ad.status,
    revision: ad.revision,
  };
}

async function request<T>(path: string, init: RequestInit = {}, authenticated = false): Promise<T & { ok?: boolean; error?: string; message?: string }> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(authenticated ? sessionHeaders() : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as T & { ok?: boolean; error?: string; message?: string };
  if (!response.ok || body.ok === false) {
    const error = new Error(String(body.message || body.error || `ADS_HTTP_${response.status}`));
    (error as Error & { code?: string; status?: number }).code = String(body.error || 'ADS_UNAVAILABLE');
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return body;
}

export async function fetchPublicAds(section?: string, city?: string): Promise<PublicAd[]> {
  const params = new URLSearchParams();
  if (section) params.set('section', section);
  if (city) params.set('city', city);
  const query = params.toString();
  try {
    const body = await request<{ campaigns?: PublicAd[] }>(`/api/ads${query ? `?${query}` : ''}`);
    return Array.isArray(body.campaigns) ? body.campaigns : [];
  } catch (cause) {
    const status = Number((cause as { status?: number })?.status || 0);
    if (status === 404 || status === 501 || status === 503) return [];
    throw cause;
  }
}

export async function fetchAdminAds(): Promise<DurableAdminAd[]> {
  const body = await request<{ campaigns?: DurableAdminAd[] }>('/api/admin/ads', {}, true);
  return Array.isArray(body.campaigns) ? body.campaigns : [];
}

export async function createAdminAd(payload: Record<string, unknown>): Promise<DurableAdminAd> {
  const body = await request<{ campaign: DurableAdminAd }>('/api/admin/ads', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);
  return body.campaign;
}

export async function transitionAdminAd(
  id: string,
  action: 'publish' | 'pause' | 'archive' | 'restore',
  expectedRevision: number,
): Promise<DurableAdminAd> {
  const body = await request<{ campaign: DurableAdminAd }>(`/api/admin/ads/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ expectedRevision }),
  }, true);
  return body.campaign;
}
