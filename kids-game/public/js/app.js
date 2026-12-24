import { LETTERS, ANIMALS, NUMBERS, COUNTABLES, SHAPES, COLORS, STICKERS, T, ACTS, PRAISE, CHILD } from './data.js';
import * as L from './logic.js';
import { state, save, resetProgress, say, hush, chime, unlockAudio, loadVoice, effect } from './device.js';
import { hudhud, garden, hills, signs, icon, ball, bucket, balloon } from './art.js';
import { burst, burstAt, clearFx, show as celebrate } from './fx.js';

const app = document.getElementById('app');
const $ = (s) => app.querySelector(s);
const $$ = (s) => [...app.querySelectorAll(s)];
const t = () => T[state.lang];
const digit = (n) => (state.lang === 'ar' && state.digits === 'ar' ? String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : String(n));
const num = (n) => NUMBERS[state.lang][n - 1];
const nameOf = (x) => x[state.lang];
const who = () => Math.max(0, CHILD.indexOf(state.child));
const act = (k) => ACTS[state.lang][k][who()];
let lastPraise = '';
const praise = () => (lastPraise = L.shuffle(PRAISE[state.lang][who()].filter((p) => p !== lastPraise))[0]);
const ROUNDS = 5;

/* ---------- screens ---------- */

// `visit` changes on every screen, so a sentence or pause that outlives its screen does nothing.
let visit = 0;
// Long effects (applause) fade out when the child moves on.
let fades = [];
const hushEffects = () => { fades.forEach((f) => f.then((stop) => stop?.())); fades = []; };
let route = ['start'];
const alive = (v) => v === visit;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function show(world, html) {
  visit++;
  clearTimeout(idle);
  hush();
  clearFx();
  hushEffects();
  app.className = world;
  app.innerHTML = html;
  app.scrollTop = 0;
  return visit;
}
function render(...r) {
  route = r;
  screens[r[0]](...r.slice(1));
}
const parentOf = { letter: 'letters', trace: 'letters', quizletters: 'letters', quizanimals: 'animals', memory: 'animals' };
function up() {
  const [name, i] = route;
  if (name === 'trace') return render('letter', i);
  render(parentOf[name + (name === 'quiz' ? i : '')] ?? 'home');
}
// The Android back button walks up one screen instead of closing the game.
function guardBack() {
  try { if (!history.state?.hudhud) history.pushState({ hudhud: 1 }, ''); } catch { /* sandboxed */ }
}
addEventListener('popstate', () => {
  if (route[0] === 'home' || route[0] === 'start') return;
  up();
  if (route[0] !== 'home') guardBack();
});
function go(...r) {
  chime('tap');
  if (route[0] === 'home') guardBack();
  render(...r);
}

const bar = (prompt, beads = '') => `<header>
  <button class="round" data-up aria-label="${parentOf[route[0] + (route[0] === 'quiz' ? route[1] : '')] ? t().back : t().home}">${parentOf[route[0] + (route[0] === 'quiz' ? route[1] : '')] ? icon.back : icon.home}</button>
  <button class="bubble" id="prompt"><span>${prompt}</span>${icon.ear}</button>${hudhud}
  ${beads}</header>`;
const beadRow = (n) => `<div class="beads" role="img" aria-label="${digit(n)}/${digit(ROUNDS)}">${Array.from({ length: ROUNDS }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;

function hear(text) {
  $('#prompt').onclick = () => say(text);
  remind(text);
  return say(text);
}
// A child who has not touched anything for a while hears the task again, twice at most.
let idle;
function remind(text) {
  const v = visit;
  let left = 2;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (!alive(v) || document.hidden || !left--) return;
      say(text).then(() => alive(v) && arm());
    }, 14000);
  };
  app.onpointerdown = () => alive(v) && arm();
  arm();
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-up],[data-go]');
  if (!b) return;
  if (b.dataset.go) return go(...b.dataset.go.split(' '));
  chime('tap');
  up();
});

/** Every finished game: the sticker is saved at once, then balloons to pop, then the big celebration. */
function finish(again) {
  const s = L.nextSticker(STICKERS, state.stickers);
  if (!state.stickers.includes(s)) state.stickers.push(s);
  save();
  balloons(() => win(s, again));
}

const BALLOONS = 10;
function balloons(done) {
  const v = show('sky', `${garden}<header><button class="round" data-up aria-label="${t().home}">${icon.home}</button><output class="tally" aria-live="off">${digit(0)}</output></header>
    <main class="air">${Array.from({ length: BALLOONS }, (_, i) => `<button class="balloon" aria-label="${t().balloon}">${balloon(COLORS[i % COLORS.length].hex)}</button>`).join('')}</main>`);
  const air = $('.air');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let popped = 0;
  const all = L.shuffle($$('.balloon')).map((el, i) => ({
    el,
    lane: ([0, 2, 4, 1, 3][i % 5] + 0.5) / 5,
    up: still ? 0.15 + 0.5 * (i % 2) : 0.12 - i * 0.11, // share of the way up; below 0 it waits under the screen
    speed: 0.12 + 0.05 * Math.random(),
    phase: Math.random() * 6,
  }));
  const pop = (b) => {
    if (b.gone || !alive(v)) return;
    b.gone = true;
    b.el.disabled = true;
    b.el.classList.add('popped');
    popped++;
    effect(`pop${1 + (popped % 3)}`, 0.9);
    const r = b.el.getBoundingClientRect();
    burst(r.x + r.width / 2, r.y + r.height * 0.4, { n: 24, speed: 460, colors: [b.el.dataset.c, '#fff', '#ffd60a'] });
    $('.tally').textContent = digit(popped);
    const counted = say(num(popped));
    if (popped < BALLOONS) return;
    Promise.all([counted, pause(900)]).then(() => alive(v) && done());
  };
  all.forEach((b, i) => {
    b.el.dataset.c = b.el.querySelector('[fill^="#"]').getAttribute('fill');
    b.el.style.zIndex = i;
    b.el.onpointerdown = () => pop(b);
    b.el.onclick = () => pop(b); // keyboard and switch access
  });
  let before = performance.now();
  const step = (now) => {
    if (!alive(v)) return;
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    const w = air.clientWidth;
    const h = air.clientHeight;
    for (const b of all) {
      if (b.gone) continue;
      if (!still) b.up += b.speed * dt;
      if (b.up > 1.1) b.up = -0.2; // a missed balloon comes round again
      const size = b.el.offsetWidth;
      const x = b.lane * w - size / 2 + (still ? 0 : Math.sin(now / 900 + b.phase) * size * 0.16);
      b.el.style.transform = `translate(${Math.max(0, Math.min(w - size, x))}px,${h - b.up * (h + size * 1.3) - (still ? size : 0)}px)`;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  say(praise());
}

function win(s, again) {
  const v = show('win', `<div class="rays" aria-hidden="true"></div>${hills}
    <div class="prize"><b>${s}</b></div>${hudhud}<h1>${[...t().win.split(' ')].map((w, i) => `<span style="animation-delay:${i * 0.15}s">${w}</span>`).join(' ')}</h1>
    <nav><button class="big" id="again">${icon.clear}${t().again}</button><button class="big soft" data-go="home">${icon.home}${t().home}</button></nav>`);
  $('#again').onclick = () => { chime('tap'); render(...again); };
  const bang = () => alive(v) && effect('boom', 0.25);
  chime('win');
  celebrate(bang);
  burstAt($('.prize'), { n: 40, speed: 620, shapes: ['star'] });
  fades.push(effect('applause', 0.35));
  setTimeout(() => alive(v) && celebrate(bang), 4600);
  $('.prize').onclick = () => { burstAt($('.prize'), { n: 30, speed: 560 }); chime('yes'); };
  say(act('win'));
}

const levelOf = (k) => state.levels[k] ?? { level: 0, streak: 0 };
function record(kind, id, clean) {
  const s = ((state.stats[kind] ??= {})[id] ??= [0, 0]);
  s[clean ? 0 : 1]++;
  state.levels[kind] = L.nextLevel(levelOf(kind), clean, 2);
  save();
}

/** Wire a set of answer buttons. Wrong taps are named, then fade; the child can always finish. */
function answers(sel, isRight, onWrong, onRight) {
  let done = false;
  let clean = true;
  const v = visit;
  $$(sel).forEach((b) => {
    b.onclick = () => {
      if (done || b.classList.contains('no')) return;
      if (isRight(b.dataset.id)) {
        done = true;
        b.classList.add('yes');
        chime('yes');
        burstAt(b);
        onRight(clean);
      } else {
        clean = false;
        b.classList.add('no');
        chime('no');
        onWrong(b.dataset.id).then(() => pause(200)).then(() => alive(v));
      }
    };
  });
}

const screens = {
  start() {
    show('home', `${garden}<div class="cover">${hudhud}<h1>${t().title}</h1>
      <button class="play" id="play" aria-label="${t().start}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13L19 12Z"/></svg></button>
      <p class="langs"><button data-lang="ar" lang="ar" aria-pressed="${state.lang === 'ar'}">العربية</button><button data-lang="en" lang="en" aria-pressed="${state.lang === 'en'}">English</button></p>
      ${canInstall() ? `<button class="link" id="install">${t().install}</button>` : ''}</div>`);
    $('#play').onclick = () => { unlockAudio(); render('home', true); };
    bindLang(() => render('start'));
    if ($('#install')) $('#install').onclick = showInstall;
  },

  home(greet) {
    show('home', `${garden}<div class="top"><button class="pill" data-lang="${state.lang === 'ar' ? 'en' : 'ar'}" lang="${state.lang === 'ar' ? 'en' : 'ar'}">${state.lang === 'ar' ? 'English' : 'العربية'}</button>
      <button class="pill" data-go="parents">${t().parents}</button></div>
      <main class="menu">${['letters', 'numbers', 'shapes', 'animals'].map((k) => `<button class="sign ${k}" data-go="${k}">${signs[k](state.lang, digit)}<span>${t()[k]}</span></button>`).join('')}</main>
      <div class="foot">${hudhud}<button class="big" data-go="stickers">${icon.star}${t().stickers} <b>${digit(state.stickers.length)}</b></button></div>`);
    bindLang(() => render('home', true));
    if (greet) say([t().welcome, act('home')]);
  },

  letters() {
    const list = LETTERS[state.lang];
    const st = state.stats[`letters-${state.lang}`] ?? {};
    show('letters', `${hills}${bar(act('pickLetter'))}<main class="grid scroll">${list.map((l, i) => `<button class="tile" data-go="letter ${i}" aria-label="${l.name}">${l.id}${L.isKnown(st[l.id]) ? '<i class="star"></i>' : ''}</button>`).join('')}</main>
      <nav><button class="big" data-go="quiz letters">${icon.find}${t().find}</button></nav>`);
    hear(act('pickLetter'));
  },

  letter(i) {
    i = +i;
    const list = LETTERS[state.lang];
    const l = list[i];
    show('letters', `${hills}${bar(l.name)}<main class="card" id="card"><button class="glyph" aria-label="${l.name}">${l.id}</button><button class="pic" aria-label="${l.word}"><b>${l.pic}</b><span>${l.word}</span></button></main>
      <nav><button class="round" id="prev" aria-label="${t().previous}">${icon.back}</button><button class="big" data-go="trace ${i}">${icon.pen}${t().trace}</button><button class="round" id="next" aria-label="${t().next}">${icon.next}</button></nav>`);
    $('.glyph').onclick = () => say(l.name);
    $('.pic').onclick = () => say(l.word);
    $('#prev').onclick = () => go('letter', (i + list.length - 1) % list.length);
    $('#next').onclick = () => go('letter', (i + 1) % list.length);
    hear([l.name, l.word]);
  },

  trace(i) {
    i = +i;
    const list = LETTERS[state.lang];
    const l = list[i];
    const v = show('letters', `${hills}${bar(act('trace'))}<main class="draw"><canvas aria-label="${l.name}"></canvas></main>
      <nav><button class="big soft" id="clear">${icon.clear}${t().clear}</button><button class="big" id="next">${t().next}${icon.next}</button></nav>`);
    $('#next').onclick = () => go('trace', (i + 1) % list.length);
    hear([l.name, act('trace')]);
    startTrace(v, l);
  },

  quiz(kind) {
    const letters = kind === 'letters';
    const items = letters ? LETTERS[state.lang] : ANIMALS;
    const key = letters ? `letters-${state.lang}` : 'animals';
    const recent = [];
    let round = 0;
    const next = () => {
      const { level } = levelOf(key);
      const target = L.pickTarget(items, state.stats[key] ?? {}, recent);
      recent.push(target.id);
      const opts = L.makeChoices(items, target, level + 2, level === 2);
      const ask = letters ? t().findLetter(target) : t().findAnimal(target);
      const v = show(kind, `${hills}${bar(ask, beadRow(round))}<main class="choices n${opts.length}">${opts.map((o) => `<button class="tile" data-id="${o.id}" aria-label="${letters ? o.name : nameOf(o)}">${letters ? o.id : o.pic}</button>`).join('')}</main>`);
      hear([ask, act(`quiz${kind}`)]);
      answers('.choices .tile', (id) => id === target.id, async (id) => {
        const o = items.find((x) => x.id === id);
        await say([letters ? t().thatLetter(o) : t().thatAnimal(o), act('tryAgain'), ask]);
      }, async (clean) => {
        record(key, target.id, clean);
        round++;
        $('.beads').outerHTML = beadRow(round);
        await Promise.all([say([praise(), ...(letters ? [target.name, target.word] : [nameOf(target), `♪${target.id}`])]), pause(1100)]);
        if (alive(v)) round < ROUNDS ? next() : finish(['quiz', kind]);
      });
    };
    next();
  },

  numbers() {
    let round = 0;
    let last = 0;
    const things = L.shuffle(COUNTABLES);
    const next = () => {
      const { level } = levelOf('numbers');
      const max = [3, 5, 10][level];
      const stats = state.stats.numbers ?? {};
      const n = L.pickTarget(Array.from({ length: max }, (_, i) => ({ id: i + 1 })), stats, [last]).id;
      last = n;
      const thing = things[round % things.length];
      const v = show('numbers', `${hills}${bar(t().howMany(thing), beadRow(round))}<main class="count"><div class="things c${n > 6 ? 'many' : n > 3 ? 'some' : 'few'}">${Array.from({ length: n }, (_, i) => `<button class="thing" aria-label="${thing.pic} ${digit(i + 1)}">${thing.pic}<b></b></button>`).join('')}</div>
        <div class="digits" hidden>${L.numberChoices(n, Math.max(3, max), 3).map((x) => `<button class="tile" data-id="${x}" aria-label="${num(x)}">${digit(x)}</button>`).join('')}</div></main>`);
      hear([t().howMany(thing), act('count')]);
      let counted = 0;
      $$('.thing').forEach((b) => {
        b.onclick = async () => {
          if (b.classList.contains('done')) return;
          b.classList.add('done');
          b.querySelector('b').textContent = digit(++counted);
          chime('tap');
          const all = counted === n;
          await Promise.all([say(num(counted)), pause(all ? 500 : 0)]);
          if (!all || !alive(v)) return;
          $('.digits').hidden = false;
          $('#prompt span').textContent = act('pickNumber');
          hear([t().howMany(thing), act('pickNumber')]);
        };
      });
      answers('.digits .tile', (id) => +id === n, (id) => say([num(+id), act('tryAgain')]), async (clean) => {
        record('numbers', n, clean);
        round++;
        $('.beads').outerHTML = beadRow(round);
        await Promise.all([say([num(n), praise()]), pause(1100)]);
        if (alive(v)) round < ROUNDS ? next() : finish(['numbers']);
      });
    };
    next();
  },

  shapes() {
    let round = 0;
    const next = () => {
      const byColor = round % 2 === 1;
      const key = byColor ? 'colors' : 'shapes';
      const set = L.shuffle(byColor ? COLORS : SHAPES).slice(0, [2, 3, 4][levelOf(key).level]);
      const paint = L.shuffle(COLORS);
      const draw = (s, i) => (byColor ? ball(s.hex) : `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="${paint[i].hex}">${s.svg}</g></svg>`);
      const home = (s) => (byColor ? bucket(s.hex) : `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="hole">${s.svg}</g></svg>`);
      const ask = act(byColor ? 'color' : 'shape');
      const v = show('shapes', `${hills}${bar(ask, beadRow(round))}<main class="match"><div class="row">${L.shuffle(set).map((s) => `<button class="slot" data-id="${s.id}" aria-label="${nameOf(s)}">${home(s)}</button>`).join('')}</div>
        <div class="row">${L.shuffle(set.map((s, i) => [s, i])).map(([s, i]) => `<button class="piece" data-id="${s.id}" aria-label="${nameOf(s)}">${draw(s, i)}</button>`).join('')}</div></main>`);
      hear(ask);
      dragMatch(byColor, async (id, clean, left) => {
        const s = set.find((x) => x.id === id);
        record(key, id, clean);
        if (left) return say([nameOf(s), praise()]);
        round++;
        $('.beads').outerHTML = beadRow(round);
        await Promise.all([say([nameOf(s), praise()]), pause(1200)]);
        if (alive(v)) round < ROUNDS ? next() : finish(['shapes']);
      }, (id) => say([nameOf(set.find((x) => x.id === id)), act('tryAgain')]));
    };
    next();
  },

  animals() {
    show('animals', `${hills}${bar(act('animals'))}<main class="grid scroll wide">${ANIMALS.map((a) => `<button class="tile named" data-id="${a.id}"><b>${a.pic}</b><span>${nameOf(a)}</span></button>`).join('')}</main>
      <nav><button class="big" data-go="quiz animals">${icon.find}${t().findAnimalBtn}</button><button class="big" data-go="memory">${icon.cards}${t().memory}</button></nav>`);
    $$('.tile').forEach((b) => {
      b.onclick = () => {
        $$('.hop').forEach((x) => x.classList.remove('hop'));
        void b.offsetWidth;
        b.classList.add('hop');
        say([nameOf(ANIMALS.find((a) => a.id === b.dataset.id)), `♪${b.dataset.id}`]);
      };
    });
    hear(act('animals'));
  },

  memory() {
    const pairs = state.pairs;
    const deck = L.memoryDeck(ANIMALS, pairs);
    const v = show('animals', `${hills}${bar(act('memory'))}<main class="memory p${pairs}">${deck.map((a, i) => `<button class="flip-card" data-i="${i}" aria-label="${digit(i + 1)}"><span class="cover-side"></span><span class="face">${a.pic}</span></button>`).join('')}</main>`);
    hear(act('memory'));
    let open = [];
    let found = 0;
    let misses = 0;
    $$('.flip-card').forEach((b) => {
      b.onclick = async () => {
        if (open.length === 2 || b.classList.contains('up')) return;
        const a = deck[b.dataset.i];
        b.classList.add('up');
        b.setAttribute('aria-label', nameOf(a));
        open.push(b);
        chime('tap');
        const pair = open;
        const match = pair.length === 2 && deck[pair[0].dataset.i].id === a.id;
        const spoken = say(match ? [nameOf(a), `♪${a.id}`, praise()] : nameOf(a));
        if (pair.length < 2) return;
        if (match) {
          pair.forEach((x) => { x.classList.add('yes'); burstAt(x, { n: 16 }); });
          open = [];
          chime('yes');
          if (++found < pairs) return;
          state.pairs = L.nextPairs(pairs, misses);
          await Promise.all([spoken, pause(900)]);
          if (alive(v)) finish(['memory']);
        } else {
          misses++;
          await pause(1300);
          if (!alive(v)) return;
          pair.forEach((x) => { x.classList.remove('up'); x.setAttribute('aria-label', digit(+x.dataset.i + 1)); });
          open = [];
        }
      };
    });
  },

  stickers() {
    const text = state.stickers.length ? t().stickersSay : t().noStickers;
    show('album', `${hills}${bar(text)}<main class="grid scroll wide">${STICKERS.map((s) => (state.stickers.includes(s) ? `<button class="sticker">${s}</button>` : '<span class="sticker empty"></span>')).join('')}</main>`);
    $$('button.sticker').forEach((b) => { b.onclick = () => { b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); chime('yes'); }; });
    hear(text);
  },

  parents(open) {
    if (!open) return gate();
    const rows = [
      [t().letters, `letters-${state.lang}`, LETTERS[state.lang]], [t().numbers, 'numbers', NUMBERS.en.map((_, i) => ({ id: i + 1 }))],
      [T[state.lang].shapes, null, null], [t().animals, 'animals', ANIMALS],
    ].map(([label, key, items]) => {
      const all = key ? items.map((i) => [i, state.stats[key]?.[i.id]]) : [...SHAPES.map((i) => [i, state.stats.shapes?.[i.id]]), ...COLORS.map((i) => [i, state.stats.colors?.[i.id]])];
      const known = all.filter(([, s]) => L.isKnown(s)).length;
      const weak = all.filter(([, s]) => s && s[1] >= s[0] && s[1]).slice(0, 6).map(([i]) => (key === 'numbers' ? digit(i.id) : key?.startsWith('letters') ? i.id : nameOf(i)));
      return `<li><b>${label}</b><span>${t().known(digit(known), digit(all.length))}</span><progress max="${all.length}" value="${known}"></progress>${weak.length ? `<small>${t().practise}: ${weak.join(state.lang === 'ar' ? '، ' : ', ')}</small>` : ''}</li>`;
    }).join('');
    const pick = (k, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${String(state[k]) === v}">${l}</button>`).join('')}</span>`;
    show('grown', `<header><button class="round" data-up aria-label="${t().home}">${icon.home}</button><h1>${t().parents}</h1></header><main class="scroll panel">
      <section><h2>${t().progress}</h2><ul>${rows}</ul></section>
      <section><div class="opt"><b>${t().language}</b>${pick('lang', [['ar', 'العربية'], ['en', 'English']])}</div>
      ${state.lang === 'ar' ? `<div class="opt"><b>${t().digits}</b>${pick('digits', [['ar', '١٢٣'], ['en', '123']])}</div>` : ''}
      ${state.lang === 'ar' ? `<div class="opt"><b>${t().child}</b>${pick('child', CHILD.map((c, i) => [c, t().childNames[i]]))}</div>` : ''}
      <div class="opt"><b>${t().sound}</b>${pick('sound', [['true', t().on], ['false', t().off]])}</div>
      <div class="opt"><button class="plain" id="voice">${icon.ear}${t().testVoice}</button></div><p>${t().voiceHelp}</p></section>
      ${canInstall() ? `<section><button class="plain" id="install">${t().install}</button></section>` : ''}
      <section><p>${t().privacy}</p><button class="plain warn" id="reset">${t().reset}</button></section></main>`);
    $$('[data-set]').forEach((b) => {
      b.onclick = () => {
        const val = b.dataset.v;
        state[b.dataset.set] = b.dataset.set === 'sound' ? val === 'true' : val;
        save();
        applyLang();
        render('parents', true);
      };
    });
    $('#voice').onclick = () => { unlockAudio(); say([t().welcome, praise()]); };
    if ($('#install')) $('#install').onclick = showInstall;
    let sure = false;
    $('#reset').onclick = (e) => {
      if (!sure) { sure = true; e.currentTarget.textContent = t().resetSure; return; }
      resetProgress();
      render('parents', true);
      $('#reset').textContent = t().resetDone;
    };
  },
};

/* ---------- helpers for single screens ---------- */

function gate() {
  show('grown', `<header><button class="round" data-up aria-label="${t().home}">${icon.home}</button><h1>${t().parents}</h1></header>
    <main class="gate"><p id="gate-text">${t().hold}</p><button class="hold" id="hold" aria-describedby="gate-text"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="ring" cx="50" cy="50" r="44" pathLength="1"/></svg></button><p>${t().holdHint}</p></main>`);
  const b = $('#hold');
  let timer;
  const down = (e) => {
    if (e.type === 'keydown' && (e.repeat || !/^(Enter| )$/.test(e.key))) return;
    e.preventDefault();
    clearTimeout(timer);
    b.classList.add('on');
    const v = visit;
    timer = setTimeout(() => alive(v) && render('parents', true), 3000);
  };
  const stop = () => { clearTimeout(timer); b.classList.remove('on'); };
  b.addEventListener('pointerdown', down);
  b.addEventListener('keydown', down);
  for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(e, stop);
}

async function startTrace(v, letter) {
  const c = $('canvas');
  const N = 56;
  await document.fonts.load('700 100px Baloo', letter.id).catch(() => {});
  if (!alive(v)) return;
  const box = c.parentElement.getBoundingClientRect();
  const css = Math.floor(Math.min(box.width, box.height));
  const S = Math.round(css * Math.min(2, devicePixelRatio || 1));
  c.width = c.height = S;
  c.style.width = c.style.height = `${css}px`;
  const layer = () => Object.assign(document.createElement('canvas'), { width: S, height: S });
  const glyph = layer();
  const g = glyph.getContext('2d', { willReadFrequently: true });
  // Fit the letter's own ink, not its line box, so short letters fill the board too.
  g.font = '700 100px Baloo, sans-serif';
  g.textAlign = 'left';
  const m = g.measureText(letter.id);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const k = (S * 0.76) / Math.max(w, h, 60);
  g.setTransform(k, 0, 0, k, (S - w * k) / 2 + m.actualBoundingBoxLeft * k, (S - h * k) / 2 + m.actualBoundingBoxAscent * k);
  g.fillStyle = '#ffd9bd';
  g.fillText(letter.id, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const px = g.getImageData(0, 0, S, S).data;
  const mask = Array.from({ length: N * N }, (_, i) => px[(Math.floor(((i / N | 0) + 0.5) * S / N) * S + Math.floor((i % N + 0.5) * S / N)) * 4 + 3] > 128);
  const parts = L.findParts(mask, N);
  const covered = new Array(N * N).fill(false);

  const paint = layer();
  const p = paint.getContext('2d');
  const out = c.getContext('2d');
  const R = S * 0.075;
  p.lineWidth = R * 2;
  p.lineCap = p.lineJoin = 'round';
  const redraw = () => {
    out.clearRect(0, 0, S, S);
    out.drawImage(glyph, 0, 0);
    // Keep the paint inside the letter: a wobbly line still looks beautiful.
    out.globalCompositeOperation = 'source-atop';
    out.drawImage(paint, 0, 0);
    out.globalCompositeOperation = 'source-over';
  };
  redraw();

  let last = null;
  let done = false;
  let hue = 0;
  const at = (e) => {
    const r = c.getBoundingClientRect();
    return [(e.clientX - r.left) * S / r.width, (e.clientY - r.top) * S / r.height];
  };
  const stroke = (a, b) => {
    p.strokeStyle = COLORS[hue].hex;
    p.beginPath();
    p.moveTo(...a);
    p.lineTo(b[0] + 0.01, b[1]);
    p.stroke();
    const cell = S / N;
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell));
    const reach = Math.ceil(R / cell);
    for (let s = 0; s <= steps; s++) {
      const cx = (a[0] + (b[0] - a[0]) * s / steps) / cell;
      const cy = (a[1] + (b[1] - a[1]) * s / steps) / cell;
      for (let y = Math.max(0, Math.floor(cy) - reach); y <= Math.min(N - 1, cy + reach); y++) {
        for (let x = Math.max(0, Math.floor(cx) - reach); x <= Math.min(N - 1, cx + reach); x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R / cell) covered[y * N + x] = true;
        }
      }
    }
    redraw();
  };
  c.onpointerdown = (e) => {
    if (last) return; // one finger draws; a resting palm is ignored
    c.setPointerCapture(e.pointerId);
    last = { id: e.pointerId, at: at(e) };
    stroke(last.at, last.at);
  };
  c.onpointermove = (e) => {
    if (last?.id !== e.pointerId) return;
    const q = at(e);
    stroke(last.at, q);
    last.at = q;
  };
  c.onpointerup = c.onpointercancel = async (e) => {
    if (last?.id !== e.pointerId) return;
    last = null;
    hue = (hue + 1) % COLORS.length;
    if (done || !L.traceDone(parts, covered)) return;
    done = true;
    c.classList.add('hop');
    chime('win');
    burstAt(c, { n: 46, speed: 640 });
    say([praise(), letter.name, letter.word]);
  };
  $('#clear').onclick = () => {
    chime('tap');
    p.clearRect(0, 0, S, S);
    covered.fill(false);
    done = false;
    c.classList.remove('hop');
    redraw();
  };
}

/** Drag a piece to its slot, or tap the piece and then the slot. */
function dragMatch(byColor, onFit, onMiss) {
  const slots = $$('.slot');
  let left = slots.length;
  let chosen = null;
  const slipped = new Set();
  const choose = (p) => {
    chosen?.classList.remove('chosen');
    chosen = p;
    p?.classList.add('chosen');
  };
  const drop = (p, s) => {
    if (s.classList.contains('full')) return false;
    choose(null);
    if (s.dataset.id !== p.dataset.id) {
      slipped.add(p.dataset.id);
      chime('no');
      s.classList.remove('shake');
      void s.offsetWidth;
      s.classList.add('shake');
      onMiss(s.dataset.id);
      return false;
    }
    left--;
    s.classList.add('full', 'hop');
    burstAt(s, { n: 18 });
    p.classList.add('gone');
    p.disabled = true;
    if (byColor) s.insertAdjacentHTML('beforeend', '<i class="star"></i>');
    else s.innerHTML = p.innerHTML;
    chime('yes');
    onFit(p.dataset.id, !slipped.has(p.dataset.id), left);
    return true;
  };
  slots.forEach((s) => { s.onclick = () => chosen && drop(chosen, s); });
  $$('.piece').forEach((p) => {
    let from = null;
    let moved = false;
    p.onpointerdown = (e) => {
      if (from) return;
      p.setPointerCapture(e.pointerId);
      from = { id: e.pointerId, x: e.clientX, y: e.clientY };
      moved = false;
    };
    p.onpointermove = (e) => {
      if (from?.id !== e.pointerId) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!moved && Math.hypot(dx, dy) < 9) return;
      moved = true;
      p.classList.add('drag');
      p.style.transform = `translate(${dx}px,${dy}px) scale(1.1)`;
    };
    const end = (e) => {
      if (from?.id !== e.pointerId) return;
      from = null;
      if (!moved) return;
      const r = p.getBoundingClientRect();
      p.classList.remove('drag');
      p.style.transform = '';
      if (e.type === 'pointercancel') return;
      const near = slots.map((s) => {
        const q = s.getBoundingClientRect();
        return [Math.hypot(q.x + q.width / 2 - r.x - r.width / 2, q.y + q.height / 2 - r.y - r.height / 2) / q.width, s];
      }).sort((a, b) => a[0] - b[0])[0];
      if (near[0] < 0.8) drop(p, near[1]);
    };
    p.onpointerup = p.onpointercancel = end;
    p.onclick = () => {
      if (moved) { moved = false; return; }
      chime('tap');
      choose(chosen === p ? null : p);
    };
  });
}

/* ---------- language and install ---------- */

function applyLang() {
  const r = document.documentElement;
  r.lang = state.lang;
  r.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  loadVoice(state.lang);
  loadVoice('sfx');
}
function bindLang(after) {
  $$('[data-lang]').forEach((b) => {
    b.onclick = () => {
      state.lang = b.dataset.lang;
      save();
      applyLang();
      after();
    };
  });
}

let installEvent = null;
const framed = window.self !== window.top;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const canInstall = () => !framed && !installed();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; $('#install')?.remove(); });

function showInstall() {
  const d = document.createElement('dialog');
  d.innerHTML = `<h2>${t().install}</h2>${installEvent ? `<button class="big" id="now">${t().installNow}</button>` : `<p>${t().installAndroid}</p><p>${t().installIos}</p>`}<button class="plain" id="shut">${t().close}</button>`;
  document.body.append(d);
  d.onclose = () => d.remove();
  d.querySelector('#shut').onclick = () => d.close();
  if (installEvent) d.querySelector('#now').onclick = () => { installEvent.prompt(); installEvent = null; d.close(); };
  d.showModal();
}

if (!framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => document.hidden && hush());
document.addEventListener('contextmenu', (e) => e.preventDefault());
applyLang();
render('start');
