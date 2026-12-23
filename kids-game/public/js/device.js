import { VOICE } from './voice.js';

// Saved state, voice and sound effects. Everything stays on the device.

const KEY = 'hudhud-v1';
const fresh = () => ({ lang: 'ar', digits: 'ar', sound: true, child: 'all', stats: {}, levels: {}, pairs: 2, stickers: [] });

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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let latest = 0;
let endClip = () => {};

/* Recorded voice: one MP3 per language holds every sentence; VOICE gives [first byte, length] of each. */
const packs = {};
const getPack = (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
export function loadVoice(lang) {
  // After an update the saved MP3 may be older than the index; its size tells, and "?fresh" skips the saved copy.
  const [start, length] = Object.values(VOICE[lang]).at(-1);
  const size = start + length;
  const url = `voice/${lang}.mp3`;
  packs[lang] ??= getPack(url)
    .then((p) => (p.byteLength === size ? p : getPack(`${url}?fresh=${size}`)))
    .then((p) => (p.byteLength === size ? p : Promise.reject(new Error('voice file does not match'))))
    .catch(() => { delete packs[lang]; return null; });
  return packs[lang];
}
// One reused element, started inside the first tap, may then play at any time on iPhone.
const player = new Audio();
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';

function playClip(pack, [start, length]) {
  const url = URL.createObjectURL(new Blob([pack.slice(start, start + length)], { type: 'audio/mpeg' }));
  return new Promise((done) => {
    const cap = setTimeout(() => end(true), 2500 + length / 4);
    const end = (ok) => { clearTimeout(cap); URL.revokeObjectURL(url); player.onended = player.onerror = null; done(ok); };
    endClip = () => end(true);
    player.onended = () => end(true);
    player.onerror = () => end(false);
    player.src = url;
    player.play().catch(() => end(false));
  });
}

/** The device's own voice: used only if a recording is missing or cannot play. */
function speak(text, lang) {
  const v = voiceFor(lang);
  if (!synth || (voices.length && !v)) return wait(900);
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) u.voice = v;
    u.lang = v?.lang ?? (lang === 'ar' ? 'ar-SA' : 'en-GB');
    u.rate = 0.85;
    u.onend = u.onerror = () => done();
    setTimeout(done, 1500 + text.length * 110);
    synth.speak(u);
  });
}

export function hush() {
  latest++;
  player.pause();
  endClip();
  synth?.cancel();
}

/** Says one sentence or several in a row; resolves when finished or interrupted. */
export async function say(lines, lang = state.lang) {
  hush();
  const id = latest;
  if (!state.sound) return wait(900);
  const pack = await Promise.race([loadVoice(lang), wait(5000)]);
  for (const line of [lines].flat()) {
    if (id !== latest) return;
    const clip = VOICE[lang][line];
    if (pack && clip && (await playClip(pack, clip))) continue;
    if (id !== latest) return;
    await speak(line, lang);
  }
}

let ctx;
export function unlockAudio() {
  player.src = SILENCE;
  player.play().catch(() => {});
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
