import { useCallback, useEffect, useRef, useState } from 'react';
import {
  classifySpeechError,
  finalTranscriptFromEvent,
  getSpeechRecognitionCtor,
  isSecureMicrophoneContext,
  speechLangForAppLanguage,
  spokenTextFromRecognition,
  type SpeechErrorKind,
  type SpeechRecognitionLike,
} from '../lib/speechRecognition';

export type SpeechPhase =
  | 'ready'
  | 'listening'
  | 'processing'
  | 'result'
  | 'permission-denied'
  | 'unsupported'
  | 'insecure'
  | 'no-speech'
  | 'error';

function detach(rec: SpeechRecognitionLike) {
  rec.onstart = null;
  rec.onresult = null;
  rec.onerror = null;
  rec.onend = null;
  rec.onspeechend = null;
  rec.onaudiostart = null;
}

const LISTEN_TIMEOUT_MS = 12_000;

async function probeMicrophonePermission(): Promise<'denied' | 'granted' | 'prompt' | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'unknown';
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'denied' || status.state === 'granted' || status.state === 'prompt') return status.state;
  } catch {
    /* Firefox / Safari may reject microphone PermissionName */
  }
  return 'unknown';
}

/**
 * One SpeechRecognition session at a time. Start must be called from a user
 * gesture (tap) so iOS Safari and Chrome permission prompts can succeed.
 * Do not await getUserMedia before start() — that breaks the gesture chain.
 */
export function useSpeechRecognition(options: { enabled: boolean; lang: string }) {
  const { enabled, lang } = options;
  const [phase, setPhase] = useState<SpeechPhase>('ready');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [errorKind, setErrorKind] = useState<SpeechErrorKind | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const closingRef = useRef(false);
  const startingRef = useRef(false);
  const hasFinalRef = useRef(false);
  const interimRef = useRef('');
  const listenTimerRef = useRef<number | null>(null);
  const langRef = useRef(lang);
  langRef.current = lang;

  const clearListenTimer = useCallback(() => {
    if (listenTimerRef.current == null) return;
    window.clearTimeout(listenTimerRef.current);
    listenTimerRef.current = null;
  }, []);

  const release = useCallback((mode: 'stop' | 'abort') => {
    clearListenTimer();
    const rec = recognitionRef.current;
    if (!rec) return;
    recognitionRef.current = null;
    detach(rec);
    try {
      if (mode === 'abort' && typeof rec.abort === 'function') rec.abort();
      else rec.stop();
    } catch {
      /* already stopped */
    }
  }, [clearListenTimer]);

  const evaluateSupport = useCallback((): SpeechPhase => {
    if (!isSecureMicrophoneContext()) return 'insecure';
    if (!getSpeechRecognitionCtor()) return 'unsupported';
    return 'ready';
  }, []);

  const reset = useCallback(() => {
    closingRef.current = false;
    startingRef.current = false;
    hasFinalRef.current = false;
    interimRef.current = '';
    clearListenTimer();
    setTranscript('');
    setInterim('');
    setErrorKind(null);
    setPhase(evaluateSupport());
  }, [clearListenTimer, evaluateSupport]);

  useEffect(() => {
    if (!enabled) {
      closingRef.current = true;
      release('abort');
      startingRef.current = false;
      return;
    }
    closingRef.current = false;
    reset();
    void probeMicrophonePermission().then((state) => {
      if (closingRef.current || !enabled) return;
      if (state === 'denied') {
        setPhase('permission-denied');
        setErrorKind('not-allowed');
      }
    });
    return () => {
      closingRef.current = true;
      release('abort');
    };
  }, [enabled, release, reset]);

  const finishWithSpeech = useCallback((finalText: string, nextInterim: string) => {
    const spoken = spokenTextFromRecognition(finalText, nextInterim);
    if (!spoken) return false;
    hasFinalRef.current = true;
    clearListenTimer();
    setTranscript(spoken);
    setInterim('');
    interimRef.current = '';
    setPhase('processing');
    return true;
  }, [clearListenTimer]);

  const start = useCallback((langOverride?: string) => {
    if (!enabled || closingRef.current) return;
    if (startingRef.current || recognitionRef.current) return;

    const support = evaluateSupport();
    if (support !== 'ready') {
      setPhase(support);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setPhase('unsupported');
      return;
    }

    setTranscript('');
    setInterim('');
    setErrorKind(null);
    hasFinalRef.current = false;
    interimRef.current = '';

    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = speechLangForAppLanguage(langOverride || langRef.current);

    rec.onstart = () => {
      if (closingRef.current) return;
      startingRef.current = false;
      setPhase('listening');
    };

    rec.onresult = (event) => {
      if (closingRef.current) return;
      const { interim: nextInterim, finalText } = finalTranscriptFromEvent(event);
      if (nextInterim) {
        interimRef.current = nextInterim;
        setInterim(nextInterim);
      }
      if (finalText) finishWithSpeech(finalText, nextInterim);
    };

    rec.onerror = (event) => {
      if (closingRef.current) return;
      const kind = classifySpeechError(event.error);
      if (kind === 'aborted') return;
      startingRef.current = false;
      clearListenTimer();
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
        detach(rec);
      }
      if ((kind === 'no-speech' || kind === 'other' || kind === 'network') && interimRef.current) {
        finishWithSpeech('', interimRef.current);
        return;
      }
      setErrorKind(kind);
      if (kind === 'not-allowed') setPhase('permission-denied');
      else if (kind === 'no-speech') setPhase('no-speech');
      else if (kind === 'unsupported') setPhase('unsupported');
      else setPhase('error');
    };

    rec.onspeechend = () => {
      if (closingRef.current || hasFinalRef.current) return;
      try { rec.stop(); } catch { /* already stopping */ }
    };

    rec.onend = () => {
      startingRef.current = false;
      clearListenTimer();
      if (recognitionRef.current === rec) recognitionRef.current = null;
      if (closingRef.current) return;
      if (hasFinalRef.current) {
        setPhase('result');
        return;
      }
      if (interimRef.current) {
        finishWithSpeech('', interimRef.current);
        setPhase('result');
        return;
      }
      setPhase((current) => {
        if (current === 'processing') return 'result';
        if (current === 'listening') return 'no-speech';
        return current;
      });
    };

    recognitionRef.current = rec;
    startingRef.current = true;
    setPhase('listening');
    try {
      rec.start();
      listenTimerRef.current = window.setTimeout(() => {
        if (closingRef.current || hasFinalRef.current) return;
        const leftover = interimRef.current;
        release('stop');
        if (leftover) {
          finishWithSpeech('', leftover);
          setPhase('result');
          return;
        }
        setPhase((current) => (current === 'listening' ? 'no-speech' : current));
      }, LISTEN_TIMEOUT_MS);
    } catch (err) {
      startingRef.current = false;
      recognitionRef.current = null;
      clearListenTimer();
      const message = err instanceof Error ? err.message : String(err);
      if (/not allowed|permission/i.test(message)) {
        setPhase('permission-denied');
        setErrorKind('not-allowed');
      } else if (!isSecureMicrophoneContext()) {
        setPhase('insecure');
      } else {
        setPhase('error');
        setErrorKind('other');
      }
    }
  }, [clearListenTimer, enabled, evaluateSupport, finishWithSpeech, release]);

  const stop = useCallback(() => {
    startingRef.current = false;
    release('stop');
  }, [release]);

  const abort = useCallback(() => {
    closingRef.current = true;
    startingRef.current = false;
    release('abort');
  }, [release]);

  return {
    phase,
    transcript,
    interim,
    errorKind,
    recognitionLang: speechLangForAppLanguage(lang),
    isListening: phase === 'listening',
    displayText: transcript || interim,
    start,
    stop,
    abort,
    reset,
  };
}
