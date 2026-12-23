// Pure game rules: no DOM, so they can be unit-tested with `node --test`.

export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Items the child gets wrong come up more; items already known come up less. */
export function weightOf([right = 0, wrong = 0] = []) {
  return Math.max(1, 4 + 2 * wrong - right);
}

export function pickTarget(items, stats, recent = [], rnd = Math.random) {
  const pool = items.filter((i) => !recent.includes(i.id));
  const from = pool.length ? pool : items;
  let r = rnd() * from.reduce((s, i) => s + weightOf(stats[i.id]), 0);
  for (const i of from) if ((r -= weightOf(stats[i.id])) < 0) return i;
  return from.at(-1);
}

/** Target plus distractors. Unless `hard`, no two options share a look-alike group. */
export function makeChoices(items, target, n, hard = false, rnd = Math.random) {
  const out = [target];
  const groups = new Set([target.group]);
  for (const i of shuffle(items, rnd)) {
    if (out.length === n) break;
    if (i.id === target.id || (!hard && groups.has(i.group))) continue;
    out.push(i);
    groups.add(i.group);
  }
  return shuffle(out, rnd);
}

/** Level 0..max: two clean answers in a row go up, two slips in a row go down. */
export function nextLevel({ level, streak }, clean, max) {
  const s = clean ? Math.max(1, streak + 1) : Math.min(-1, streak - 1);
  if (s >= 2) return { level: Math.min(max, level + 1), streak: 0 };
  if (s <= -2) return { level: Math.max(0, level - 1), streak: 0 };
  return { level, streak: s };
}

export const isKnown = ([right = 0, wrong = 0] = []) => right >= 2 && right > wrong;

export function numberChoices(n, max, count, rnd = Math.random) {
  const others = shuffle(Array.from({ length: max }, (_, i) => i + 1).filter((x) => x !== n), rnd);
  return shuffle([n, ...others.slice(0, count - 1)], rnd);
}

export function memoryDeck(items, pairs, rnd = Math.random) {
  const chosen = shuffle(items, rnd).slice(0, pairs);
  return shuffle([...chosen, ...chosen], rnd);
}

/** Memory size follows how the last board went. */
export function nextPairs(pairs, misses) {
  const sizes = [2, 3, 4, 6];
  const i = Math.max(0, sizes.indexOf(pairs));
  if (misses <= pairs) return sizes[Math.min(3, i + 1)];
  if (misses > pairs * 3) return sizes[Math.max(0, i - 1)];
  return sizes[i];
}

/** Label connected parts of a size×size mask, so letter dots must be coloured as well as the body. */
export function findParts(mask, size) {
  const label = new Int16Array(mask.length).fill(-1);
  const totals = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const id = totals.length;
    let n = 0;
    const stack = [s];
    label[s] = id;
    while (stack.length) {
      const c = stack.pop();
      n++;
      const x = c % size;
      const y = (c - x) / size;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = ny * size + nx;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || !mask[k] || label[k] >= 0) continue;
        label[k] = id;
        stack.push(k);
      }
    }
    totals.push(n);
  }
  return { label, totals };
}

export function traceDone({ label, totals }, covered, need = 0.8) {
  const got = totals.map(() => 0);
  covered.forEach((c, i) => { if (c && label[i] >= 0) got[label[i]]++; });
  // Specks of a few cells are rendering noise, not part of the letter.
  return totals.some((t) => t >= 4) && totals.every((t, i) => t < 4 || got[i] / t >= need);
}

export function nextSticker(all, owned, rnd = Math.random) {
  return all.find((s) => !owned.includes(s)) ?? all[Math.floor(rnd() * all.length)];
}
