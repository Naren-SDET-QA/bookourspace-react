import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X, Sparkles, ArrowRight } from 'lucide-react';
import { allIndianLanguages, AppLanguage, translations } from '../utils/translations';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useSpeechRecognition, type SpeechPhase } from '../hooks/useSpeechRecognition';
import { readStoredVoiceLang, storeVoiceLang, type SpeechErrorKind } from '../lib/speechRecognition';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearch: (transcript: string) => void;
  currentLang: AppLanguage;
}

function statusCopy(
  phase: SpeechPhase,
  errorKind: SpeechErrorKind | null,
  lang: AppLanguage,
  t: (typeof translations)[AppLanguage],
  recognitionLang: string,
): string {
  if (phase === 'listening') return `${t.listening} (${recognitionLang})`;
  if (phase === 'processing') {
    return lang === 'te' ? 'ప్రాసెస్ అవుతోంది…' : lang === 'hi' ? 'प्रोसेस हो रहा है…' : 'Processing…';
  }
  if (phase === 'result') {
    return lang === 'te' ? 'విన్నాము' : lang === 'hi' ? 'सुना गया' : 'Heard. Searching…';
  }
  if (phase === 'permission-denied') {
    return lang === 'te'
      ? 'మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో ఆన్ చేయండి, లేదా కింది సూచనను ఎంచుకోండి.'
      : lang === 'hi'
      ? 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग में चालू करें, या नीचे सुझाव चुनें।'
      : 'Permission denied. Allow the microphone in the browser, or tap a suggestion.';
  }
  if (phase === 'unsupported') {
    return lang === 'te'
      ? 'ఈ బ్రౌజర్‌లో వాయిస్ సెర్చ్ లేదు. కింద ఉన్న బటన్‌ను ఎంచుకోండి.'
      : lang === 'hi'
      ? 'इस ब्राउज़र में वॉइस सर्च उपलब्ध नहीं है। नीचे दिए विकल्प चुनें।'
      : 'Voice search is not supported in this browser. Tap a suggestion below.';
  }
  if (phase === 'insecure') {
    return lang === 'te'
      ? 'మైక్ HTTPS లేదా localhostపై మాత్రమే పని చేస్తుంది. సూచనలు ఇప్పటికీ పని చేస్తాయి.'
      : lang === 'hi'
      ? 'माइक्रोफ़ोन HTTPS या localhost पर ही चलता है। सुझाव फिर भी काम करते हैं।'
      : 'Microphone needs HTTPS or localhost. LAN HTTP is blocked. Suggestions still work.';
  }
  if (phase === 'no-speech') {
    return lang === 'te'
      ? 'మాట వినిపించలేదు. మళ్ళీ మైక్ నొక్కండి.'
      : lang === 'hi'
      ? 'आवाज़ नहीं मिली। माइक दबाकर फिर कोशिश करें।'
      : 'No speech heard. Tap the mic to try again.';
  }
  if (phase === 'error' && errorKind === 'language') {
    return 'This browser cannot recognise that language. Switch language and try again.';
  }
  if (phase === 'error' && errorKind === 'network') {
    return 'Speech service is unavailable. Check the network, then try again.';
  }
  if (phase === 'error' && errorKind === 'audio-capture') {
    return 'No microphone was found. Connect a mic or tap a suggestion.';
  }
  if (phase === 'error') {
    return lang === 'te'
      ? 'వాయిస్ గుర్తించలేకపోయాము. మళ్ళీ ప్రయత్నించండి లేదా సూచన నొక్కండి.'
      : 'Could not catch that. Please speak again or tap a suggestion.';
  }
  return t.tapToSpeak;
}

function phaseLabel(phase: SpeechPhase): string {
  if (phase === 'listening') return 'Listening';
  if (phase === 'processing' || phase === 'result') return 'Processing';
  if (phase === 'permission-denied') return 'Permission denied';
  if (phase === 'unsupported' || phase === 'insecure') return 'Unsupported';
  if (phase === 'no-speech') return 'No speech';
  if (phase === 'error') return 'Error';
  return 'Ready';
}

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({
  isOpen,
  onClose,
  onSearch,
  currentLang,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const micButtonRef = useRef<HTMLButtonElement | null>(null);
  const appliedRef = useRef(false);
  const [voiceLang, setVoiceLang] = useState<AppLanguage>(() => readStoredVoiceLang(currentLang) as AppLanguage);
  const t = translations[voiceLang] || translations[currentLang] || translations.en;
  const speech = useSpeechRecognition({ enabled: isOpen, lang: voiceLang });
  const isListening = speech.isListening;

  useDialogFocus(isOpen, onClose, panelRef, micButtonRef);

  useEffect(() => {
    if (!isOpen) {
      appliedRef.current = false;
      return;
    }
    appliedRef.current = false;
    setVoiceLang(readStoredVoiceLang(currentLang) as AppLanguage);
  }, [isOpen, currentLang]);

  useEffect(() => {
    if (!isOpen || speech.phase !== 'result') return;
    const text = speech.transcript.trim();
    if (!text || appliedRef.current) return;
    appliedRef.current = true;
    const timer = window.setTimeout(() => {
      onSearch(text);
      onClose();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isOpen, speech.phase, speech.transcript, onSearch, onClose]);

  const handleApplySearch = (query: string) => {
    if (!query.trim()) return;
    appliedRef.current = true;
    speech.abort();
    onSearch(query.trim());
    onClose();
  };

  const handleClose = () => {
    appliedRef.current = true;
    speech.abort();
    onClose();
  };

  const chooseLanguage = (next: AppLanguage) => {
    setVoiceLang(next);
    storeVoiceLang(next);
    if (speech.isListening) {
      speech.stop();
    }
  };

  const toggleListening = () => {
    if (speech.phase === 'unsupported' || speech.phase === 'insecure') return;
    if (speech.isListening) {
      speech.stop();
      return;
    }
    appliedRef.current = false;
    speech.start(voiceLang);
  };

  if (!isOpen) return null;

  const engineBlocked = speech.phase === 'unsupported' || speech.phase === 'insecure';
  const micBlocked = speech.phase === 'permission-denied' || engineBlocked;
  const statusMessage = statusCopy(speech.phase, speech.errorKind, voiceLang, t, speech.recognitionLang);
  const displayText = speech.displayText;

  return (
    <div className="fixed inset-0 z-[220] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-search-title"
        data-testid="voice-search-dialog"
        data-voice-phase={speech.phase}
        data-voice-lang={speech.recognitionLang}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 text-center space-y-5 shadow-2xl relative overflow-hidden"
      >
        <button
          onClick={handleClose}
          aria-label="Close voice search"
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-[#4A148C] dark:text-purple-300 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Voice Search</span>
          </div>
          <h3 id="voice-search-title" className="text-lg font-black text-slate-900 dark:text-white">
            {t.speakNow}
          </h3>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#4A148C] dark:text-purple-300" data-testid="voice-search-phase">
            {phaseLabel(speech.phase)}
          </p>
          <p className="text-xs text-slate-500" data-testid="voice-search-status" aria-live="polite">
            {statusMessage}
          </p>
        </div>

        <div className="text-left">
          <label htmlFor="voice-search-language" className="mb-1.5 block text-[11px] font-bold text-slate-500">
            Voice language
          </label>
          <select
            id="voice-search-language"
            data-testid="voice-search-language"
            aria-label="Voice search language"
            value={voiceLang}
            disabled={isListening}
            onChange={(event) => chooseLanguage(event.target.value as AppLanguage)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#4A148C] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {allIndianLanguages.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label} ({option.englishName})
              </option>
            ))}
          </select>
        </div>

        <div className="py-2 flex justify-center">
          <div className="relative">
            {isListening && (
              <>
                <div className="absolute inset-0 rounded-full bg-[#4A148C]/20 animate-ping" />
                <div className="absolute -inset-3 rounded-full bg-amber-400/20 animate-pulse" />
              </>
            )}
            <button
              ref={micButtonRef}
              type="button"
              onClick={toggleListening}
              aria-label="Voice search"
              aria-pressed={isListening}
              disabled={engineBlocked}
              className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center shadow-xl transition-all duration-300 ${
                isListening
                  ? 'bg-red-500 hover:bg-red-600 text-white scale-110'
                  : micBlocked
                  ? 'bg-slate-400 text-white'
                  : 'bg-[#4A148C] hover:bg-purple-900 text-white'
              }`}
            >
              {micBlocked && !isListening ? (
                <MicOff className="w-8 h-8 text-white/80" />
              ) : (
                <Mic className={`w-8 h-8 ${isListening ? 'animate-pulse text-white' : 'text-white'}`} />
              )}
            </button>
          </div>
        </div>

        <div className="min-h-12 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-center">
          {displayText ? (
            <div className="space-y-2 w-full">
              <span className="text-sm font-extrabold text-[#4A148C] dark:text-purple-300" data-testid="voice-search-transcript">
                "{displayText}"
              </span>
              {speech.transcript && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => handleApplySearch(speech.transcript)}
                    className="px-4 py-1.5 rounded-full bg-[#4A148C] hover:bg-purple-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <span>Search Now</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-400 italic">
              {isListening ? 'Listening… speak clearly' : t.tapToSpeak}
            </span>
          )}
        </div>

        {(speech.phase === 'no-speech' || speech.phase === 'error' || speech.phase === 'permission-denied') && (
          <button
            type="button"
            onClick={() => { appliedRef.current = false; speech.start(voiceLang); }}
            className="mx-auto rounded-full border border-purple-200 px-4 py-1.5 text-xs font-bold text-[#4A148C] hover:bg-purple-50 dark:border-purple-800 dark:text-purple-300"
          >
            Try again
          </button>
        )}

        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-500 text-left">
            Or tap a popular service:
          </div>
          <div className="flex flex-wrap gap-1.5 justify-start">
            {t.voiceSuggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleApplySearch(item)}
                className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 text-[#4A148C] dark:text-purple-300 border border-purple-200 dark:border-purple-800 transition"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
