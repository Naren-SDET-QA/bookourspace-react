import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { subcategoryTranslations } from '../src/utils/translations.ts';
import {
  classifySpeechError,
  englishAliasForSpokenService,
  finalTranscriptFromEvent,
  getSpeechRecognitionCtor,
  includesServiceToken,
  isSecureMicrophoneContext,
  looksLikeServiceVoiceQuery,
  speechLangForAppLanguage,
  spokenTextFromRecognition,
} from '../src/lib/speechRecognition.ts';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('classifies SpeechRecognition errors without collapsing them to one message', () => {
  assert.equal(classifySpeechError('not-allowed'), 'not-allowed');
  assert.equal(classifySpeechError('service-not-allowed'), 'not-allowed');
  assert.equal(classifySpeechError('no-speech'), 'no-speech');
  assert.equal(classifySpeechError('aborted'), 'aborted');
  assert.equal(classifySpeechError('audio-capture'), 'audio-capture');
  assert.equal(classifySpeechError('network'), 'network');
  assert.equal(classifySpeechError('language-not-supported'), 'language');
  assert.equal(classifySpeechError('not-supported'), 'unsupported');
  assert.equal(classifySpeechError('no-match'), 'other');
});

test('maps app languages to SpeechRecognition BCP-47 tags', () => {
  assert.equal(speechLangForAppLanguage('te'), 'te-IN');
  assert.equal(speechLangForAppLanguage('hi'), 'hi-IN');
  assert.equal(speechLangForAppLanguage('ta'), 'ta-IN');
  assert.equal(speechLangForAppLanguage('kn'), 'kn-IN');
  assert.equal(speechLangForAppLanguage('ml'), 'ml-IN');
  assert.equal(speechLangForAppLanguage('mr'), 'mr-IN');
  assert.equal(speechLangForAppLanguage('bn'), 'bn-IN');
  assert.equal(speechLangForAppLanguage('gu'), 'gu-IN');
  assert.equal(speechLangForAppLanguage('pa'), 'pa-IN');
  assert.equal(speechLangForAppLanguage('or'), 'or-IN');
  assert.equal(speechLangForAppLanguage('ur'), 'ur-IN');
  assert.equal(speechLangForAppLanguage('en'), 'en-IN');
  assert.equal(speechLangForAppLanguage(undefined), 'en-IN');
});

test('secure microphone context is true only when isSecureContext is true', () => {
  assert.equal(isSecureMicrophoneContext(undefined), false);
  assert.equal(isSecureMicrophoneContext({ isSecureContext: true }), true);
  assert.equal(isSecureMicrophoneContext({ isSecureContext: false }), false);
});

test('SpeechRecognition constructor is read from the standard or webkit name', () => {
  const Ctor = function SpeechRecognition() {};
  assert.equal(getSpeechRecognitionCtor(undefined), null);
  assert.equal(getSpeechRecognitionCtor({}), null);
  assert.equal(getSpeechRecognitionCtor({ SpeechRecognition: Ctor }), Ctor);
  assert.equal(getSpeechRecognitionCtor({ webkitSpeechRecognition: Ctor }), Ctor);
});

test('short service tokens do not match inside unrelated words', () => {
  assert.equal(includesServiceToken('place', 'AC'), false);
  assert.equal(includesServiceToken('teacher', 'AC'), false);
  assert.equal(includesServiceToken('ac repair', 'AC'), true);
  assert.equal(includesServiceToken('need an electrician', 'Electrician'), true);
});

test('service-like spoken queries are detected from English and Indian-language labels', () => {
  assert.equal(looksLikeServiceVoiceQuery('House cleaning', subcategoryTranslations), true);
  assert.equal(looksLikeServiceVoiceQuery('ఎలక్ట్రీషియన్', subcategoryTranslations), true);
  assert.equal(looksLikeServiceVoiceQuery('Dance class', subcategoryTranslations), false);
});

test('SpeechRecognition results keep every final and leftover interim words', () => {
  const parsed = finalTranscriptFromEvent({
    resultIndex: 1,
    results: [
      { 0: { transcript: 'house ' }, isFinal: false, length: 1 },
      { 0: { transcript: 'House cleaning' }, isFinal: true, length: 1 },
    ],
  });
  assert.equal(parsed.finalText, 'House cleaning');
  assert.equal(parsed.interim, 'house');
  assert.equal(spokenTextFromRecognition('', 'Electrician'), 'Electrician');
  assert.equal(spokenTextFromRecognition('Plumber', 'plumb'), 'Plumber');
});

test('spoken Telugu and Hindi service names alias onto English catalogue keys', () => {
  assert.equal(englishAliasForSpokenService('ఎలక్ట్రీషియన్', subcategoryTranslations), 'Electrician');
  assert.equal(englishAliasForSpokenService('हाउस क्लीनिंग', subcategoryTranslations), 'House cleaning');
});

test('voice modal starts recognition from a tap, not on open', () => {
  const modal = source('src/components/VoiceSearchModal.tsx');
  const hook = source('src/hooks/useSpeechRecognition.ts');
  assert.match(modal, /data-voice-phase=\{speech\.phase\}/);
  assert.match(modal, /Permission denied/);
  assert.match(modal, /aria-pressed=\{isListening\}/);
  assert.match(modal, /t\.voiceSuggestions\.map/);
  assert.match(modal, /data-testid="voice-search-language"/);
  assert.match(modal, /allIndianLanguages\.map/);
  assert.doesNotMatch(modal, /recognition\.start\(/);
  assert.match(hook, /rec\.start\(\)/);
  assert.match(hook, /Do not await getUserMedia before start/);
  assert.match(hook, /spokenTextFromRecognition/);
  assert.match(source('src/App.tsx'), /incomingSearchQuery=\{servicesVoiceQuery\}/);
  assert.match(source('src/App.tsx'), /onOpenVoiceSearch=\{\(\) => setIsVoiceSearchOpen\(true\)\}/);
  assert.match(source('src/components/HomeServicesSection.tsx'), /incomingQuery=\{incomingSearchQuery\}/);
  assert.match(source('src/components/HomeTriangleExperience.tsx'), /runSearch\(incomingQuery\)/);
});
