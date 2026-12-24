import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import * as L from '../public/js/logic.js';
import { VOICE } from '../public/js/voice.js';
import { LETTERS, ANIMALS, NUMBERS, STICKERS, T, allLines, al } from '../public/js/data.js';
import { SFX } from '../public/js/sfx.js';

test('every sentence has a recording inside its voice file', () => {
  for (const lang of ['ar', 'en']) {
    const size = statSync(new URL(`../public/voice/${lang}.mp3`, import.meta.url)).size;
    const lines = allLines(lang);
    assert.deepEqual(Object.keys(VOICE[lang]).sort(), [...lines].sort());
    for (const l of lines) assert.ok(VOICE[lang][l][1] > 1000 && VOICE[lang][l][0] + VOICE[lang][l][1] <= size, l);
  }
});

test('Arabic "the" doubles sun letters only', () => {
  assert.equal(al('سَمَكَة').normalize(), 'السَّمَكَة'.normalize());
  assert.equal(al('قِرْد'), 'القِرْد');
});

test('content is complete and ids are unique', () => {
  assert.equal(LETTERS.ar.length, 28);
  assert.equal(LETTERS.en.length, 26);
  for (const l of [LETTERS.ar, LETTERS.en, ANIMALS]) assert.equal(new Set(l.map((x) => x.id)).size, l.length);
  assert.equal(NUMBERS.ar.length, 10);
  assert.equal(new Set(STICKERS).size, STICKERS.length);
  assert.deepEqual(Object.keys(T.ar).sort(), Object.keys(T.en).sort());
});

test('Arabic words start with their letter; English ones too, except X', () => {
  for (const l of LETTERS.ar) assert.equal(l.word[0], l.id);
  for (const l of LETTERS.en) if (l.id !== 'X') assert.equal(l.word[0], l.id);
});

test('choices always hold the target once, and no look-alikes when easy', () => {
  for (const items of [LETTERS.ar, LETTERS.en, ANIMALS]) for (const t of items) for (const n of [2, 3, 4]) {
    const c = L.makeChoices(items, t, n);
    assert.equal(c.length, n);
    assert.equal(c.filter((x) => x.id === t.id).length, 1);
    assert.equal(new Set(c.map((x) => x.group)).size, n);
    assert.equal(new Set(L.makeChoices(items, t, n, true).map((x) => x.id)).size, n);
  }
});

test('missed items come up more often, recent ones do not repeat', () => {
  assert.ok(L.weightOf([0, 3]) > L.weightOf() && L.weightOf() > L.weightOf([3, 0]));
  assert.ok(L.weightOf([99, 0]) >= 1);
  for (let i = 0; i < 200; i++) assert.notEqual(L.pickTarget(ANIMALS, {}, ['lion']).id, 'lion');
});

test('level rises after two clean answers, falls after two slips, stays in range', () => {
  let s = { level: 0, streak: 0 };
  s = L.nextLevel(L.nextLevel(s, true, 2), true, 2);
  assert.equal(s.level, 1);
  s = L.nextLevel(L.nextLevel(s, false, 2), false, 2);
  assert.equal(s.level, 0);
  assert.equal(L.nextLevel({ level: 0, streak: -1 }, false, 2).level, 0);
  assert.equal(L.nextLevel({ level: 2, streak: 1 }, true, 2).level, 2);
});

test('number choices, memory decks and stickers', () => {
  for (let n = 1; n <= 10; n++) {
    const c = L.numberChoices(n, 10, 3);
    assert.ok(c.includes(n) && new Set(c).size === 3);
  }
  const d = L.memoryDeck(ANIMALS, 4).map((a) => a.id);
  assert.equal(d.length, 8);
  assert.equal(new Set(d).size, 4);
  assert.equal(L.nextPairs(2, 0), 3);
  assert.equal(L.nextPairs(6, 0), 6);
  assert.equal(L.nextPairs(4, 20), 3);
  assert.equal(L.nextSticker(['a', 'b'], ['a']), 'b');
  assert.ok(L.nextSticker(['a', 'b'], ['a', 'b']));
});

test('tracing needs every part of the letter, dots included', () => {
  const size = 6;
  const mask = [...'111100', ...'111100', ...'000000', ...'000000', ...'001100', ...'001100'].map(Number);
  const parts = L.findParts(mask, size);
  assert.deepEqual(parts.totals, [8, 4]);
  assert.equal(L.traceDone(parts, mask), true);
  assert.equal(L.traceDone(parts, mask.map((m, i) => (i < 12 ? m : 0))), false);
});

test('every shipped file is in the offline list', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const root = new URL('../public/', import.meta.url);
  for (const d of ['js', 'css', 'icons', 'voice']) for (const f of readdirSync(new URL(d, root)).filter((x) => !x.endsWith('.txt'))) assert.ok(sw.includes(`'${d}/${f}'`), `${d}/${f}`);
  for (const [, f] of sw.matchAll(/'([\w-]+\/[\w.-]+)'/g)) assert.ok(existsSync(new URL(f, root)), f);
});

test('sound effects fit in their pack and name real animals', () => {
  const size = statSync(new URL('../public/voice/sfx.mp3', import.meta.url)).size;
  for (const [name, [from, length]] of Object.entries(SFX)) assert.ok(length > 0 && from + length <= size, name);
  for (const name of ['pop1', 'pop2', 'pop3', 'applause', 'boom']) assert.ok(SFX[name], name);
  // No recording yet: these tiles say only the name.
  assert.deepEqual(ANIMALS.map((a) => a.id).filter((id) => !SFX[id]), ['camel', 'monkey', 'turtle', 'bee']);
});
