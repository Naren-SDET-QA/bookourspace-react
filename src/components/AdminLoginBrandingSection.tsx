import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Eye, Image as ImageIcon, Loader2, Palette, RefreshCcw, Save, ShieldCheck, Upload,
} from 'lucide-react';
import {
  BRANDING_IMAGE_MAX_BYTES,
  BRANDING_IMAGE_TYPES,
  fetchLoginBrandingAdmin,
  publishLoginBranding,
  restoreLoginBrandingDefaults,
  saveLoginBrandingDraft,
  uploadLoginBrandingImage,
} from '../lib/loginBrandingClient';
import {
  LOGIN_BRANDING_DEFAULTS,
  type LoginBrandingConfig,
  type LoginLogoPosition,
  type LoginLogoVariant,
  type LoginBrandingState,
} from '../lib/loginBranding';

interface AdminLoginBrandingSectionProps {
  canManageBranding?: boolean;
  onNotify?: (message: string) => void;
}

type UploadField = 'topArtworkUrl' | 'skylineUrl' | 'backgroundImageUrl' | 'logoLightUrl' | 'logoDarkUrl';

const TEXT_FIELDS: Array<{ key: keyof LoginBrandingConfig; label: string; max: number; multiline?: boolean }> = [
  { key: 'heading', label: 'Login heading', max: 80 },
  { key: 'subtitle', label: 'Login subtitle', max: 160 },
  { key: 'tagline', label: 'Tagline', max: 200 },
  { key: 'supportingText', label: 'Supporting text', max: 240, multiline: true },
];

const IMAGE_FIELDS: Array<{ key: UploadField; label: string; help: string }> = [
  { key: 'topArtworkUrl', label: 'Top banner / artwork', help: 'Logo, tagline and skyline artwork shown above the card.' },
  { key: 'backgroundImageUrl', label: 'Full-screen background image', help: 'Optional image behind the whole login screen (cover).' },
  { key: 'skylineUrl', label: 'Skyline artwork (custom logo mode)', help: 'Used as the background when a custom logo is set.' },
  { key: 'logoLightUrl', label: 'Logo — light variant', help: 'Shown on the light login background.' },
  { key: 'logoDarkUrl', label: 'Logo — dark variant', help: 'Shown when the dark logo variant is selected.' },
];

const VISIBILITY_FIELDS: Array<{ key: keyof LoginBrandingConfig; label: string }> = [
  { key: 'showTopArtwork', label: 'Top banner / skyline' },
  { key: 'showSubtitle', label: 'Login subtitle' },
  { key: 'showTagline', label: 'Custom tagline' },
  { key: 'showShieldIcon', label: 'Shield icon in button' },
  { key: 'showSupportingText', label: 'Supporting text' },
];

function formatDate(value: string | null): string {
  if (!value) return '—';
  try { return new Date(value).toLocaleString(); } catch { return value; }
}

function Preview({ config }: { config: LoginBrandingConfig }) {
  const variantLogo = config.logoVariant === 'dark' ? config.logoDarkUrl : config.logoLightUrl;
  const logo = variantLogo || (config.logoVariant === 'dark' ? config.logoLightUrl : config.logoDarkUrl);
  const usesDefault = config.topArtworkUrl === LOGIN_BRANDING_DEFAULTS.topArtworkUrl;
  const topArtwork = logo && usesDefault ? config.skylineUrl : config.topArtworkUrl;
  const logoPosition = config.logoPosition === 'left' ? 'justify-start' : config.logoPosition === 'right' ? 'justify-end' : 'justify-center';
  return (
    <div
      className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-2xl"
      style={{ background: config.backgroundImageUrl ? `url("${config.backgroundImageUrl}") center/cover, linear-gradient(180deg, ${config.backgroundColorStart} 0%, ${config.backgroundColorMid} 55%, ${config.backgroundColorEnd} 100%)` : `linear-gradient(180deg, ${config.backgroundColorStart} 0%, ${config.backgroundColorMid} 55%, ${config.backgroundColorEnd} 100%)` }}
      data-testid="login-branding-preview"
    >
      <div className="relative">
        {config.showTopArtwork && <img src={topArtwork} alt="" className="block w-full" />}
        {config.showTopArtwork && logo && (
          <div className={`absolute left-0 right-0 flex px-4 ${logoPosition}`} style={{ top: `${config.logoOffsetY}px` }}>
            <img src={logo} alt="BOS logo preview" style={{ width: `${config.logoSize}%` }} />
          </div>
        )}
        {config.showTopArtwork && config.showTagline && config.tagline && (
          <p className="absolute left-3 right-3 top-[130px] text-center text-[11px] font-semibold text-[#0b2a6f]">{config.tagline}</p>
        )}
      </div>
      <div className="mx-3 -mt-1 rounded-[20px] bg-white p-4 shadow-xl">
        <p className="text-center text-[15px] font-extrabold text-[#0a1b5e]">{config.heading}</p>
        {config.showSubtitle && <p className="mt-1 text-center text-[10px] font-semibold text-[#52627b]">{config.subtitle}</p>}
        <div className="mt-3 flex h-8 items-center rounded-full border border-[#c9ddf2] px-3 text-[10px] text-[#6e7d93]">
          🇮🇳 <span className="ml-1 font-bold text-slate-800">+91</span>
          <span className="ml-2 text-slate-300">|</span>
          <span className="ml-2">Enter Mobile Number</span>
        </div>
        <div
          className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full text-[11px] font-bold text-white"
          style={{ background: `linear-gradient(180deg, ${config.buttonColorStart} 0%, ${config.buttonColorEnd} 100%)` }}
        >
          {config.showShieldIcon && <ShieldCheck className="h-3.5 w-3.5" />} Send OTP
        </div>
        {config.showSupportingText && config.supportingText && (
          <p className="mt-2 text-center text-[9px] font-medium text-slate-500">{config.supportingText}</p>
        )}
      </div>
      <div className="mt-3 h-14 w-full" style={{ background: 'linear-gradient(180deg, #cfe9fd 0%, #0a5ccc 60%, #073f86 100%)' }} />
    </div>
  );
}

export function AdminLoginBrandingSection({ canManageBranding = true, onNotify }: AdminLoginBrandingSectionProps) {
  const [state, setState] = useState<LoginBrandingState | null>(null);
  const [draft, setDraft] = useState<LoginBrandingConfig>({ ...LOGIN_BRANDING_DEFAULTS });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'save' | 'publish' | 'restore' | null>(null);
  const [uploading, setUploading] = useState<UploadField | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInputs = useRef<Partial<Record<UploadField, HTMLInputElement | null>>>({});

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const next = await fetchLoginBrandingAdmin();
      setState(next);
      setDraft(next.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'LOGIN_BRANDING_UNAVAILABLE');
      setDraft({ ...LOGIN_BRANDING_DEFAULTS });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const update = <K extends keyof LoginBrandingConfig>(key: K, value: LoginBrandingConfig[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const handleUpload = async (field: UploadField, file: File | undefined) => {
    if (!file) return;
    setUploading(field);
    setError('');
    try {
      if (!BRANDING_IMAGE_TYPES.includes(file.type as (typeof BRANDING_IMAGE_TYPES)[number])) throw new Error('UNSUPPORTED_IMAGE_TYPE');
      if (file.size <= 0 || file.size > BRANDING_IMAGE_MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');
      const uploaded = await uploadLoginBrandingImage(file);
      update(field, uploaded.url);
      onNotify?.('Image uploaded. Save the draft and publish to go live.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'LOGIN_BRANDING_UPLOAD_FAILED');
    } finally {
      setUploading(null);
      const input = fileInputs.current[field];
      if (input) input.value = '';
    }
  };

  const save = async () => {
    setBusy('save'); setError(''); setNotice('');
    try {
      const next = await saveLoginBrandingDraft(draft);
      setState(next); setDraft(next.draft);
      setNotice('Draft saved. Publish to update the login screen.');
      onNotify?.('Login branding draft saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'LOGIN_BRANDING_SAVE_FAILED'); }
    finally { setBusy(null); }
  };

  const publish = async () => {
    setBusy('publish'); setError(''); setNotice('');
    try {
      const next = await publishLoginBranding(draft);
      setState(next); setDraft(next.published);
      setNotice('Published. The mobile login screen now uses this configuration.');
      onNotify?.('Login branding published.');
    } catch (e) { setError(e instanceof Error ? e.message : 'LOGIN_BRANDING_PUBLISH_FAILED'); }
    finally { setBusy(null); }
  };

  const restore = async () => {
    if (typeof window !== 'undefined' && !window.confirm('Restore the default BookOurSpace login branding and publish it now?')) return;
    setBusy('restore'); setError(''); setNotice('');
    try {
      const next = await restoreLoginBrandingDefaults();
      setState(next); setDraft(next.published);
      setNotice('Default BookOurSpace branding restored and published.');
      onNotify?.('Default login branding restored.');
    } catch (e) { setError(e instanceof Error ? e.message : 'LOGIN_BRANDING_RESTORE_FAILED'); }
    finally { setBusy(null); }
  };

  const meta = state?.meta;
  const source = state?.source;
  const disabled = loading || !canManageBranding || busy !== null || uploading !== null;

  return (
    <div className="space-y-5 p-4 sm:p-6" data-testid="admin-login-branding">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white"><Palette className="h-5 w-5 text-indigo-600" /> Login Screen &amp; Branding</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">
            Manage the mobile login heading, artwork, logo, colours and optional elements. Authentication, Supabase identity verification and role routing are not affected.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
          <span className={`rounded-full px-2 py-1 ${source === 'database' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            {source === 'database' ? `Version ${meta?.version ?? 0}` : 'Default branding'}
          </span>
          {!canManageBranding && <span className="rounded-full bg-rose-50 px-2 py-1 text-rose-700">Read-only</span>}
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{notice}</p>}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">Text</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {TEXT_FIELDS.map((field) => (
                <label key={field.key} className={`block text-xs font-bold text-slate-700 dark:text-slate-300 ${field.multiline ? 'sm:col-span-2' : ''}`}>
                  {field.label}
                  {field.multiline ? (
                    <textarea
                      value={String(draft[field.key] || '')}
                      maxLength={field.max}
                      disabled={disabled}
                      onChange={(event) => update(field.key, event.target.value as never)}
                      rows={2}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-slate-950"
                    />
                  ) : (
                    <input
                      value={String(draft[field.key] || '')}
                      maxLength={field.max}
                      disabled={disabled}
                      onChange={(event) => update(field.key, event.target.value as never)}
                      className="mt-1 min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal dark:border-slate-700 dark:bg-slate-950"
                    />
                  )}
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">Artwork &amp; logo</h3>
            <div className="mt-3 space-y-3">
              {IMAGE_FIELDS.map((field) => (
                <div key={field.key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{field.label}</p>
                      <p className="text-[11px] text-slate-500">{field.help}</p>
                      <input
                        value={String(draft[field.key] || '')}
                        disabled={disabled}
                        onChange={(event) => update(field.key, event.target.value as never)}
                        placeholder="/assets/brand/… or uploaded Storage URL"
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2 text-[11px] font-normal dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={(node) => { fileInputs.current[field.key] = node; }}
                        type="file"
                        accept={BRANDING_IMAGE_TYPES.join(',')}
                        className="hidden"
                        onChange={(event) => void handleUpload(field.key, event.target.files?.[0])}
                      />
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => fileInputs.current[field.key]?.click()}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        {uploading === field.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload
                      </button>
                      {field.key.startsWith('logo') && draft[field.key] && (
                        <button type="button" disabled={disabled} onClick={() => update(field.key, '')} className="text-[11px] font-bold text-rose-600 underline">Remove</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Logo variant
                  <select value={draft.logoVariant} disabled={disabled} onChange={(event) => update('logoVariant', event.target.value as LoginLogoVariant)} className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Logo position
                  <select value={draft.logoPosition} disabled={disabled} onChange={(event) => update('logoPosition', event.target.value as LoginLogoPosition)} className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Logo size ({draft.logoSize}%)
                  <input type="range" min={20} max={70} value={draft.logoSize} disabled={disabled} onChange={(event) => update('logoSize', Number(event.target.value))} className="mt-2 w-full" />
                </label>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Logo vertical offset ({draft.logoOffsetY})
                  <input type="range" min={-40} max={80} value={draft.logoOffsetY} disabled={disabled} onChange={(event) => update('logoOffsetY', Number(event.target.value))} className="mt-2 w-full" />
                </label>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">Colours &amp; visible elements</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {([
                ['backgroundColorStart', 'Background top'],
                ['backgroundColorMid', 'Background middle'],
                ['backgroundColorEnd', 'Background bottom'],
                ['buttonColorStart', 'Button top'],
                ['buttonColorEnd', 'Button bottom'],
              ] as const).map(([key, label]) => (
                <label key={key} className="text-xs font-bold text-slate-700 dark:text-slate-300">{label}
                  <span className="mt-1 flex items-center gap-2">
                    <input type="color" value={draft[key]} disabled={disabled} onChange={(event) => update(key, event.target.value)} className="h-9 w-12 cursor-pointer rounded border border-slate-300" />
                    <input value={draft[key]} disabled={disabled} onChange={(event) => update(key, event.target.value)} className="min-h-9 w-full rounded-lg border border-slate-300 px-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950" />
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {VISIBILITY_FIELDS.map((field) => (
                <label key={field.key} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={Boolean(draft[field.key])} disabled={disabled} onChange={(event) => update(field.key, event.target.checked as never)} className="h-4 w-4 accent-indigo-600" />
                  {field.label}
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-800 dark:text-slate-100"><Eye className="h-4 w-4" /> Live preview</h3>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Mobile</span>
            </div>
            <Preview config={draft} />
            <p className="mt-3 text-center text-[10px] text-slate-500">Preview only. OTP authentication is unchanged.</p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <button type="button" onClick={() => void save()} disabled={disabled} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-black text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
              {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save draft
            </button>
            <button type="button" onClick={() => void publish()} disabled={disabled} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 text-xs font-black text-white disabled:opacity-50">
              {busy === 'publish' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Publish
            </button>
            <button type="button" onClick={() => void restore()} disabled={disabled} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-xs font-black text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
              {busy === 'restore' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />} Restore defaults
            </button>
            <div className="space-y-1 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
              <p><strong>Last updated:</strong> {formatDate(meta?.updatedAt ?? null)}{meta?.updatedBy ? ` · ${meta.updatedBy}` : ''}</p>
              <p><strong>Last published:</strong> {formatDate(meta?.publishedAt ?? null)}{meta?.publishedBy ? ` · ${meta.publishedBy}` : ''}</p>
              <p><strong>Storage:</strong> references only · images validated (PNG/JPEG/WebP, ≤5 MB)</p>
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 text-[11px] leading-5 text-indigo-900 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-200">
            <p className="flex items-center gap-1 font-black"><ImageIcon className="h-3.5 w-3.5" /> Defaults preserved</p>
            <p className="mt-1">Restoring defaults reinstates the pixel-matched login screen. The login session, Supabase identity verification and role routing are never modified by branding.</p>
            <p className="mt-1 flex items-center gap-1 font-semibold"><ShieldCheck className="h-3.5 w-3.5" /> Server + database Admin-only authorization.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default AdminLoginBrandingSection;
