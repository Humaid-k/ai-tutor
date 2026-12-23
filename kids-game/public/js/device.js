// Saved state, voice and sound effects. Everything stays on the device.

const KEY = 'hudhud-v1';
const fresh = () => ({ lang: 'ar', digits: 'ar', sound: true, stats: {}, levels: {}, pairs: 2, stickers: [] });

function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh(); }
}
export const state = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: play on without saving */ }
}
export function resetProgress() {
  Object.assign(state, { stats: {}, levels: {}, pairs: 2, stickers: [] });
  save();
}

const synth = window.speechSynthesis;
let voices = [];
const loadVoices = () => { voices = synth?.getVoices() ?? []; };
loadVoices();
synth?.addEventListener?.('voiceschanged', loadVoices);

const voiceFor = (lang) => {
  const own = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  // Local voices keep working offline.
  return own.find((v) => v.localService) ?? own[0];
};
/** false only when the device listed its voices and none fits. */
export const hasVoice = (lang) => !!synth && (!voices.length || !!voiceFor(lang));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let latest = 0;

/** Resolves when the sentence ends, or after a cap, since some engines never report the end. */
export function say(text, lang = state.lang) {
  const id = ++latest;
  if (!state.sound || !hasVoice(lang)) { synth?.cancel(); return wait(900); }
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = voiceFor(lang);
    if (v) u.voice = v;
    u.lang = v?.lang ?? (lang === 'ar' ? 'ar-SA' : 'en-GB');
    u.rate = 0.85;
    u.pitch = 1.15;
    u.onend = u.onerror = () => done();
    setTimeout(done, 1500 + text.length * 110);
    const go = () => { if (id === latest) synth.speak(u); };
    // iOS needs the first speak() inside the tap itself; after cancel() engines need a short breath.
    if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(go, 60); } else go();
  });
}
export const hush = () => { latest++; synth?.cancel(); };

let ctx;
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* no Web Audio */ }
}
const TUNES = { tap: [[660, 0]], yes: [[523, 0], [659, 0.09], [784, 0.18]], no: [[294, 0], [262, 0.12]], win: [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.5], [1047, 0.62]] };
export function chime(name) {
  if (!state.sound || !ctx) return;
  for (const [f, at] of TUNES[name]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.27);
  }
}
