import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GUIDED_TOUR_NARRATION_DEFAULTS,
  GUIDED_TOUR_NARRATION_STORAGE_KEY,
  createGuidedTourNarration,
  rankNarrationVoices,
  validateNarrationPreferences
} from '../src/guided-tour-narration.js';

const root = new URL('../', import.meta.url);
const memoryStorage = initial => {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    value: key => values.get(key)
  };
};
const speechFixture = (initialVoices = []) => {
  let voices = initialVoices;
  const events = [];
  const listeners = new Map();
  class Utterance {
    constructor(text) { this.text = text; }
  }
  const synthesis = {
    getVoices: () => voices,
    cancel: () => events.push('cancel'),
    speak: utterance => events.push({ type: 'speak', utterance }),
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: (name, listener) => { if (listeners.get(name) === listener) listeners.delete(name); }
  };
  return {
    windowRef: { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance },
    events,
    setVoices(next) { voices = next; listeners.get('voiceschanged')?.(); }
  };
};

test('narration defaults off and speaks only after opt-in', () => {
  const fixture = speechFixture([{ name: 'Browser Default', lang: 'en-US', default: true }]);
  const storage = memoryStorage();
  const narration = createGuidedTourNarration({ windowRef: fixture.windowRef, storage, requestedLanguage: 'en-US' });
  assert.deepEqual(narration.getPreferences(), GUIDED_TOUR_NARRATION_DEFAULTS);
  assert.equal(narration.speak('Not yet'), false);
  assert.equal(fixture.events.some(event => event?.type === 'speak'), false);
  narration.setEnabled(true);
  assert.equal(narration.speak('Current step'), true);
  assert.deepEqual(fixture.events.slice(-2).map(event => typeof event === 'string' ? event : event.type), ['cancel', 'speak']);
  const spoken = fixture.events.at(-1).utterance;
  assert.equal(spoken.text, 'Current step');
  assert.equal(spoken.rate, 0.95);
  assert.equal(spoken.pitch, 1);
  assert.equal(spoken.volume, 1);
});

test('voice ranking honors selection and prioritizes enhanced same-language voices', () => {
  const voices = [
    { name: 'French Default', lang: 'fr-FR', default: true },
    { name: 'English Default', lang: 'en-US', default: true },
    { name: 'English Natural', lang: 'en-GB', default: false },
    { name: 'English Basic', lang: 'en-US', default: false }
  ];
  assert.equal(rankNarrationVoices(voices, {}, 'en-US')[0].name, 'English Natural');
  assert.equal(rankNarrationVoices(voices, { voiceName: 'English Basic', language: 'en-US' }, 'en-US')[0].name, 'English Basic');
});

test('voiceschanged refreshes browser-provided choices', () => {
  const fixture = speechFixture([{ name: 'Initial', lang: 'en-US' }]);
  const narration = createGuidedTourNarration({ windowRef: fixture.windowRef, storage: memoryStorage() });
  const snapshots = [];
  narration.subscribeVoices(voices => snapshots.push(voices.map(voice => voice.name)));
  fixture.setVoices([{ name: 'Enhanced Voice', lang: 'en-US' }, { name: 'Second Voice', lang: 'en-CA' }]);
  assert.deepEqual(snapshots, [['Initial'], ['Enhanced Voice', 'Second Voice']]);
  narration.destroy();
});

test('persisted narration preferences are validated, bounded, and limited to approved fields', () => {
  const validated = validateNarrationPreferences({
    enabled: 'yes', voiceName: 42, language: 'en-US', rate: 99, pitch: -2, volume: 4,
    text: 'must not persist', audio: 'must not persist'
  });
  assert.deepEqual(validated, { enabled: false, voiceName: '', language: 'en-US', rate: 1.3, pitch: 0.7, volume: 1 });
  const fixture = speechFixture();
  const storage = memoryStorage({
    [GUIDED_TOUR_NARRATION_STORAGE_KEY]: JSON.stringify({ enabled: true, voiceName: 'Chosen', language: 'en-US', rate: 0.1, pitch: 9, volume: -1, speechText: 'private' })
  });
  const narration = createGuidedTourNarration({ windowRef: fixture.windowRef, storage });
  assert.deepEqual(narration.getPreferences(), { enabled: true, voiceName: 'Chosen', language: 'en-US', rate: 0.7, pitch: 1.3, volume: 0 });
  narration.setPreferences({ rate: 1.1 });
  assert.deepEqual(Object.keys(JSON.parse(storage.value(GUIDED_TOUR_NARRATION_STORAGE_KEY))).sort(), ['enabled','language','pitch','rate','voiceName','volume'].sort());
});

test('unsupported Web Speech API leaves narration safely unavailable', () => {
  const narration = createGuidedTourNarration({ windowRef: {}, storage: memoryStorage() });
  assert.equal(narration.supported, false);
  assert.equal(narration.speak('Visible instructions still work'), false);
  assert.doesNotThrow(() => narration.cancel());
  assert.doesNotThrow(() => narration.destroy());
});

test('narration implementation uses no external speech, fetch, recording, or microphone API', async () => {
  const [helper, tour] = await Promise.all([
    readFile(new URL('src/guided-tour-narration.js', root), 'utf8'),
    readFile(new URL('src/guided-tour.js', root), 'utf8')
  ]);
  assert.match(helper, /speechSynthesis/);
  assert.match(helper, /SpeechSynthesisUtterance/);
  assert.doesNotMatch(helper + tour, /\bfetch\s*\(|getUserMedia|MediaRecorder|AudioContext|webkitAudioContext|cloud.{0,12}(?:tts|speech)/i);
});
