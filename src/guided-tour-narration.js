export const GUIDED_TOUR_NARRATION_STORAGE_KEY = 'asset-management-guided-tour-narration-v1';
export const GUIDED_TOUR_NARRATION_DEFAULTS = Object.freeze({
  enabled: false,
  voiceName: '',
  language: '',
  rate: 0.95,
  pitch: 1,
  volume: 1
});

const NATURAL_VOICE_PATTERN = /natural|neural|enhanced|premium/i;
const clamp = (value, minimum, maximum, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
};
const baseLanguage = language => String(language || '').trim().toLowerCase().split('-')[0];
const approvedPreferences = preferences => ({
  enabled: preferences.enabled === true,
  voiceName: typeof preferences.voiceName === 'string' ? preferences.voiceName.slice(0, 200) : '',
  language: typeof preferences.language === 'string' ? preferences.language.slice(0, 35) : '',
  rate: clamp(preferences.rate, 0.7, 1.3, GUIDED_TOUR_NARRATION_DEFAULTS.rate),
  pitch: clamp(preferences.pitch, 0.7, 1.3, GUIDED_TOUR_NARRATION_DEFAULTS.pitch),
  volume: clamp(preferences.volume, 0, 1, GUIDED_TOUR_NARRATION_DEFAULTS.volume)
});

export function validateNarrationPreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...GUIDED_TOUR_NARRATION_DEFAULTS };
  return approvedPreferences({ ...GUIDED_TOUR_NARRATION_DEFAULTS, ...value });
}

export function readNarrationPreferences(storage = globalThis.localStorage) {
  try {
    return validateNarrationPreferences(JSON.parse(storage?.getItem(GUIDED_TOUR_NARRATION_STORAGE_KEY) || 'null'));
  } catch {
    return { ...GUIDED_TOUR_NARRATION_DEFAULTS };
  }
}

export function rankNarrationVoices(voices, preferences = {}, requestedLanguage = 'en-US') {
  const list = Array.from(voices || []);
  if (!list.length) return [];
  const preferredName = String(preferences.voiceName || '');
  const preferredLanguage = String(preferences.language || '');
  const exact = list.find(voice => voice.name === preferredName && (!preferredLanguage || voice.lang === preferredLanguage));
  const desiredLanguage = preferredLanguage || requestedLanguage;
  const desiredBase = baseLanguage(desiredLanguage);
  const sameLanguage = list.filter(voice => baseLanguage(voice.lang) === desiredBase);
  const score = voice => (NATURAL_VOICE_PATTERN.test(voice.name) ? 4 : 0) + (voice.default ? 2 : 0) + (String(voice.lang).toLowerCase() === String(desiredLanguage).toLowerCase() ? 1 : 0);
  const rankedSameLanguage = sameLanguage.map((voice, order) => ({ voice, order }))
    .sort((a, b) => score(b.voice) - score(a.voice) || a.order - b.order)
    .map(entry => entry.voice);
  const fallback = list.map((voice, order) => ({ voice, order }))
    .sort((a, b) => Number(b.voice.default) - Number(a.voice.default) || a.order - b.order)
    .map(entry => entry.voice);
  return [...new Set([exact, ...rankedSameLanguage, ...fallback].filter(Boolean))];
}

export function cancelGuidedTourNarration(windowRef = globalThis.window) {
  const synthesis = windowRef?.speechSynthesis;
  if (synthesis && typeof synthesis.cancel === 'function') synthesis.cancel();
}

export function createGuidedTourNarration({
  windowRef = globalThis.window,
  storage = globalThis.localStorage,
  requestedLanguage = globalThis.navigator?.language || 'en-US'
} = {}) {
  const synthesis = windowRef?.speechSynthesis;
  const Utterance = windowRef?.SpeechSynthesisUtterance;
  const supported = Boolean(synthesis && typeof synthesis.speak === 'function' && typeof synthesis.cancel === 'function' && typeof Utterance === 'function');
  let preferences = readNarrationPreferences(storage);
  let voices = supported && typeof synthesis.getVoices === 'function' ? Array.from(synthesis.getVoices()) : [];
  const subscribers = new Set();

  const persist = () => {
    preferences = approvedPreferences(preferences);
    try { storage?.setItem(GUIDED_TOUR_NARRATION_STORAGE_KEY, JSON.stringify(preferences)); } catch { /* Browser storage may be unavailable. */ }
    return { ...preferences };
  };
  const notifyVoices = () => subscribers.forEach(listener => listener([...voices]));
  const refreshVoices = () => {
    voices = supported && typeof synthesis.getVoices === 'function' ? Array.from(synthesis.getVoices()) : [];
    notifyVoices();
    return [...voices];
  };
  const cancel = () => { if (supported) synthesis.cancel(); };
  const selectVoice = () => rankNarrationVoices(voices, preferences, requestedLanguage)[0] || null;
  const setPreferences = patch => {
    preferences = approvedPreferences({ ...preferences, ...patch });
    return persist();
  };
  const setEnabled = enabled => setPreferences({ enabled: enabled === true });
  const speak = (text, { force = false } = {}) => {
    cancel();
    if (!supported || (!preferences.enabled && !force) || typeof text !== 'string' || !text.trim()) return false;
    const utterance = new Utterance(text.trim());
    const voice = selectVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else if (preferences.language || requestedLanguage) {
      utterance.lang = preferences.language || requestedLanguage;
    }
    utterance.rate = preferences.rate;
    utterance.pitch = preferences.pitch;
    utterance.volume = preferences.volume;
    synthesis.speak(utterance);
    return true;
  };
  const subscribeVoices = listener => {
    subscribers.add(listener);
    listener([...voices]);
    return () => subscribers.delete(listener);
  };
  const handleVoicesChanged = () => refreshVoices();
  if (supported) {
    if (typeof synthesis.addEventListener === 'function') synthesis.addEventListener('voiceschanged', handleVoicesChanged);
    else synthesis.onvoiceschanged = handleVoicesChanged;
  }
  const destroy = () => {
    cancel();
    subscribers.clear();
    if (!supported) return;
    if (typeof synthesis.removeEventListener === 'function') synthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    else if (synthesis.onvoiceschanged === handleVoicesChanged) synthesis.onvoiceschanged = null;
  };

  return {
    supported,
    cancel,
    destroy,
    getPreferences: () => ({ ...preferences }),
    getVoices: () => [...voices],
    refreshVoices,
    selectVoice,
    setEnabled,
    setPreferences,
    speak,
    subscribeVoices
  };
}
