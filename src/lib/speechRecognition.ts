/**
 * Browser Web Speech helpers for Services voice search.
 *
 * Recognition still runs through the browser's SpeechRecognition /
 * webkitSpeechRecognition implementation. This module never invents a
 * transcript; it only classifies support, permission, and errors.
 */

export type SpeechErrorKind =
  | 'not-allowed'
  | 'no-speech'
  | 'aborted'
  | 'audio-capture'
  | 'network'
  | 'unsupported'
  | 'language'
  | 'other';

export const VOICE_SEARCH_LANG_KEY = 'bos_voice_search_lang_v1';

const APP_LANGS = ['te', 'en', 'hi', 'ta', 'kn', 'ml', 'mr', 'bn', 'gu', 'pa', 'or', 'ur'] as const;
export type VoiceAppLanguage = (typeof APP_LANGS)[number];

export function isVoiceAppLanguage(value: string | undefined): value is VoiceAppLanguage {
  return Boolean(value && (APP_LANGS as readonly string[]).includes(value));
}

export function readStoredVoiceLang(fallback: string): VoiceAppLanguage {
  const fb = isVoiceAppLanguage(fallback) ? fallback : 'en';
  if (typeof window === 'undefined') return fb;
  try {
    const stored = window.sessionStorage.getItem(VOICE_SEARCH_LANG_KEY);
    if (isVoiceAppLanguage(stored || '')) return stored as VoiceAppLanguage;
  } catch {
    /* private mode */
  }
  return fb;
}

export function storeVoiceLang(lang: string): void {
  if (!isVoiceAppLanguage(lang) || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(VOICE_SEARCH_LANG_KEY, lang);
  } catch {
    /* private mode */
  }
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0?: { transcript?: string; confidence?: number };
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onspeechend: ((ev: Event) => void) | null;
  onaudiostart: ((ev: Event) => void) | null;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

export function getSpeechRecognitionCtor(
  target: SpeechWindow | undefined = typeof window === 'undefined' ? undefined : (window as SpeechWindow),
): SpeechRecognitionCtor | null {
  if (!target) return null;
  return target.SpeechRecognition || target.webkitSpeechRecognition || null;
}

/** Microphone capture is allowed on HTTPS and localhost; LAN HTTP is not a secure context. */
export function isSecureMicrophoneContext(
  target: Pick<Window, 'isSecureContext'> | undefined = typeof window === 'undefined' ? undefined : window,
): boolean {
  return Boolean(target && target.isSecureContext === true);
}

export function speechLangForAppLanguage(lang: string | undefined): string {
  switch (lang) {
    case 'te':
      return 'te-IN';
    case 'hi':
      return 'hi-IN';
    case 'ta':
      return 'ta-IN';
    case 'kn':
      return 'kn-IN';
    case 'ml':
      return 'ml-IN';
    case 'mr':
      return 'mr-IN';
    case 'bn':
      return 'bn-IN';
    case 'gu':
      return 'gu-IN';
    case 'pa':
      return 'pa-IN';
    case 'or':
      return 'or-IN';
    case 'ur':
      return 'ur-IN';
    default:
      return 'en-IN';
  }
}

export function classifySpeechError(error: string | undefined): SpeechErrorKind {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'no-speech':
      return 'no-speech';
    case 'aborted':
      return 'aborted';
    case 'audio-capture':
      return 'audio-capture';
    case 'network':
      return 'network';
    case 'language-not-supported':
      return 'language';
    case 'not-supported':
      return 'unsupported';
    default:
      return 'other';
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Short tokens such as "AC" must not match inside "place" or "teacher". */
export function includesServiceToken(haystack: string, needle: string): boolean {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase().trim();
  if (!n) return false;
  if (n.length <= 3) {
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(n)}([^\\p{L}\\p{N}]|$)`, 'iu').test(h);
  }
  return h.includes(n);
}

const SERVICE_VOICE_HINTS = [
  'clean',
  'electric',
  'plumb',
  'ac repair',
  'air condition',
  'carpenter',
  'paint',
  'maid',
  'car wash',
  'appliance',
  'pest',
  'salon',
  'cook',
  'helper',
  'geyser',
  'fridge',
  'refrigerator',
  'washing machine',
  'plumber',
  'electrician',
  'carpenter',
  'painter',
  'house cleaning',
];

export function englishAliasForSpokenService(
  query: string,
  subcategoryTranslations: Record<string, { te: string; hi: string }>,
): string | null {
  const lower = query.toLowerCase().trim();
  if (!lower) return null;
  for (const [key, trans] of Object.entries(subcategoryTranslations)) {
    if (
      includesServiceToken(lower, key) ||
      includesServiceToken(lower, trans.te) ||
      includesServiceToken(lower, trans.hi)
    ) {
      return key;
    }
  }
  return null;
}

export function looksLikeServiceVoiceQuery(
  query: string,
  subcategoryTranslations: Record<string, { te: string; hi: string }>,
): boolean {
  const lower = query.toLowerCase().trim();
  if (!lower) return false;
  if (SERVICE_VOICE_HINTS.some((hint) => includesServiceToken(lower, hint) || lower.includes(hint))) {
    return true;
  }
  for (const [key, trans] of Object.entries(subcategoryTranslations)) {
    if (
      includesServiceToken(lower, key) ||
      includesServiceToken(lower, trans.te) ||
      includesServiceToken(lower, trans.hi)
    ) {
      return true;
    }
  }
  return false;
}

export function finalTranscriptFromEvent(event: SpeechRecognitionEventLike): { interim: string; finalText: string } {
  let interim = '';
  let finalText = '';
  const results = event.results;
  for (let i = 0; i < results.length; i++) {
    const piece = String(results[i]?.[0]?.transcript ?? '');
    if (results[i]?.isFinal) finalText += piece;
    else interim += piece;
  }
  return { interim: interim.trim(), finalText: finalText.trim() };
}

/** Prefer a final result; keep interim words if the engine ended without a final. */
export function spokenTextFromRecognition(finalText: string, interim: string): string {
  return finalText.trim() || interim.trim();
}
