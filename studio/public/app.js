// AI Studio front end — plain ES modules, no build step.

// ---------- tiny DOM helper (text is always set via textContent, never innerHTML) ----------
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error ?? `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

let toastTimer;
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isError ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), 3500);
}

// ---------- state ----------
const S = {
  me: null,
  demo: false,
  signupOpen: false,
  catalog: null,
  form: {
    video: { mode: 'text', modelKey: null, prompt: '', motion: 'none', aspect: '16:9', duration: 5, negativePrompt: '', seed: '', image: null, source: null },
    image: { mode: 'text', modelKey: null, prompt: '', style: 'none', aspect: '16:9', numImages: 1, negativePrompt: '', seed: '', image: null, source: null },
  },
  pollTimer: null,
  submitting: false,
};

const MOTION_ANIM = {
  'dolly-in': 'zoomIn', 'dolly-out': 'zoomOut', 'crash-zoom': 'crash', 'dolly-zoom': 'zoomOut',
  'orbit-left': 'orbitL', 'orbit-right': 'orbitR', '360-orbit': 'spin', 'crane-up': 'up', 'crane-down': 'down',
  'pan-left': 'panL', 'pan-right': 'panR', 'tilt-up': 'up', 'whip-pan': 'whip', tracking: 'panR',
  'fpv-drone': 'crash', handheld: 'shake', 'bullet-time': 'spin', overhead: 'down', 'low-angle': 'zoomIn',
};

const fmtUsd = (credits) => `$${(credits * (S.catalog?.creditValueUsd ?? 0.01)).toFixed(2)}`;
const fmtDate = (s) => new Date(s.replace(' ', 'T') + 'Z').toLocaleString();
const modelByKey = (k) => S.catalog.models.find((m) => m.key === k);
const priceLabel = (m) => (m.kind === 'video' ? `${m.cost.perSecond} cr/s` : `${m.cost.perImage} cr/img`);

function estimate(kind) {
  const f = S.form[kind];
  const m = modelByKey(f.modelKey);
  if (!m) return 0;
  return kind === 'video' ? Math.ceil(m.cost.perSecond * f.duration) : Math.ceil(m.cost.perImage * f.numImages);
}

function setCredits(n) {
  if (S.me) S.me.credits = n;
  const el = document.querySelector('.credits-pill b');
  if (el) el.textContent = n.toLocaleString();
}

// ---------- boot ----------
async function boot() {
  const [me, catalog] = await Promise.all([api('/api/me'), api('/api/catalog')]);
  S.me = me.user;
  S.demo = me.demo;
  S.signupOpen = me.signupOpen;
  S.catalog = catalog;
  window.addEventListener('hashchange', render);
  render();
}

function route() {
  const [, page = 'video'] = location.hash.split('/');
  return page;
}

function render() {
  clearTimeout(S.pollTimer);
  const root = document.getElementById('app');
  root.replaceChildren();
  if (!S.me) return root.append(authView());
  const page = route();
  root.append(topbar(page));
  if (page === 'video' || page === 'image') root.append(createView(page));
  else if (page === 'gallery') root.append(galleryView());
  else if (page === 'credits') root.append(creditsView());
  else if (page === 'admin' && S.me.isAdmin) root.append(adminView());
  else location.hash = '#/video';
}

// ---------- auth ----------
function authView() {
  let mode = S.signupOpen ? 'register' : 'login';
  const wrap = h('div', { class: 'auth' });
  const draw = () => {
    const err = h('div', { class: 'error' });
    const email = h('input', { type: 'email', placeholder: 'you@example.com', autocomplete: 'email', required: true });
    const name = h('input', { type: 'text', placeholder: 'Your name (optional)', autocomplete: 'name' });
    const pass = h('input', { type: 'password', placeholder: 'Password (8+ characters)', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true });
    const submit = h('button', { class: 'btn', type: 'submit' }, mode === 'login' ? 'Sign in' : 'Create account');
    const form = h(
      'form',
      {
        class: 'panel',
        onsubmit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          err.textContent = '';
          try {
            const r = await api(`/api/auth/${mode}`, { body: { email: email.value, password: pass.value, name: name.value } });
            S.me = r.user;
            if (!location.hash || location.hash === '#/') location.hash = '#/video'; // triggers render via hashchange
            else render();
          } catch (ex) {
            err.textContent = ex.message;
            submit.disabled = false;
          }
        },
      },
      h('a', { class: 'logo', href: '#/video' }, h('i'), 'AI Studio'),
      h('p', { class: 'sub', style: { textAlign: 'center', margin: 0 } },
        mode === 'register' && !S.me ? 'Create your account. The first account becomes the admin.' : 'Sign in to your studio.'),
      mode === 'register' && h('label', { class: 'field' }, h('span', {}, 'Name'), name),
      h('label', { class: 'field' }, h('span', {}, 'Email'), email),
      h('label', { class: 'field' }, h('span', {}, 'Password'), pass),
      err,
      submit,
      S.signupOpen &&
        h('p', { class: 'sub', style: { textAlign: 'center', margin: 0 } },
          mode === 'login' ? 'New here? ' : 'Have an account? ',
          h('button', { type: 'button', class: 'link', onclick: () => { mode = mode === 'login' ? 'register' : 'login'; draw(); } }, mode === 'login' ? 'Create an account' : 'Sign in')),
    );
    wrap.replaceChildren(form);
    email.focus();
  };
  draw();
  return wrap;
}

// ---------- top bar ----------
function topbar(page) {
  const link = (p, label) => h('a', { href: `#/${p}`, class: page === p ? 'active' : '' }, label);
  return h(
    'header',
    { class: 'topbar' },
    h('a', { class: 'logo', href: '#/video' }, h('i'), 'AI Studio'),
    h('nav', { class: 'nav' }, link('video', 'Video'), link('image', 'Image'), link('gallery', 'Gallery'), link('credits', 'Credits'), S.me.isAdmin && link('admin', 'Admin')),
    S.demo && h('span', { class: 'demo-badge', title: 'No FAL_KEY set: results are placeholders and cost you nothing.' }, 'DEMO MODE'),
    h('a', { class: 'credits-pill', href: '#/credits', title: 'Your credit balance' }, h('b', {}, S.me.credits.toLocaleString()), 'credits'),
    h('button', { class: 'icon-btn', onclick: async () => { await api('/api/auth/logout', { method: 'POST' }); S.me = null; render(); } }, 'Sign out'),
  );
}

// ---------- create (video / image) ----------
function createView(kind) {
  const f = S.form[kind];
  const controls = h('div', { class: 'panel controls' });
  const feedGrid = h('div', { class: 'grid' });
  const feed = h('section', {}, h('div', { class: 'feed-head' }, h('h1', {}, kind === 'video' ? 'Your videos' : 'Your images'), h('a', { href: '#/gallery', class: 'icon-btn', style: { textDecoration: 'none' } }, 'Open gallery')), feedGrid);

  const drawControls = () => {
    const models = S.catalog.models.filter((m) => m.kind === kind && m.modes.includes(f.mode));
    if (!models.some((m) => m.key === f.modelKey)) f.modelKey = models[0]?.key;
    const model = modelByKey(f.modelKey);
    if (model.aspects.length && !model.aspects.includes(f.aspect)) f.aspect = model.aspects[0];
    if (kind === 'video' && !model.durations.includes(f.duration)) f.duration = model.durations[0];
    if (kind === 'image') f.numImages = Math.min(f.numImages, model.maxImages ?? 1);

    const cost = estimate(kind);
    const genBtn = h('button', { class: 'btn', disabled: S.submitting, onclick: () => submit(kind, genBtn, () => refreshFeed(kind, feedGrid)) },
      S.submitting ? 'Submitting…' : `Generate · ${cost} credits`);

    const seg = (values, current, onPick, fmt = (v) => v) =>
      h('div', { class: 'seg' }, values.map((v) => h('button', { class: v === current ? 'on' : '', onclick: () => { onPick(v); drawControls(); } }, fmt(v))));

    const textModeLabel = kind === 'video' ? 'Text → Video' : 'Text → Image';
    const imageModeLabel = kind === 'video' ? 'Image → Video' : 'Edit image';

    controls.replaceChildren(...[
      h('div', { class: 'tabs' },
        h('button', { class: f.mode === 'text' ? 'on' : '', onclick: () => { f.mode = 'text'; drawControls(); } }, textModeLabel),
        h('button', { class: f.mode === 'image' ? 'on' : '', onclick: () => { f.mode = 'image'; drawControls(); } }, imageModeLabel)),

      f.mode === 'image' && imageDrop(f, drawControls, kind === 'video' ? 'Start frame' : 'Image to edit'),

      h('label', { class: 'field' }, h('span', {}, 'Prompt'),
        h('textarea', {
          placeholder: kind === 'video'
            ? (f.mode === 'image' ? 'Describe what happens: “she turns and smiles as wind blows her hair”' : 'A lone astronaut walking across red dunes at golden hour, dust swirling')
            : (f.mode === 'image' ? 'Describe the change: “make it night, add neon signs”' : 'Portrait of an old fisherman, weathered face, morning fog over the harbor'),
          value: f.prompt,
          maxLength: 2000,
          oninput: (e) => (f.prompt = e.target.value),
          onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) genBtn.click(); },
        })),

      kind === 'video' &&
        h('div', {}, h('h2', {}, 'Camera motion'),
          h('div', { class: 'motions' }, S.catalog.motions.map((m) =>
            h('button', {
              class: 'chip motion' + (f.motion === m.key ? ' on' : ''),
              style: { '--anim': MOTION_ANIM[m.key] ?? 'none' },
              onclick: () => { f.motion = m.key; drawControls(); },
            }, h('span', { class: 'glyph' }), m.label)))),

      h('div', {}, h('h2', {}, 'Style'), seg(S.catalog.styles.map((s) => s.key), f.style ?? 'none', (v) => (f.style = v), (k) => S.catalog.styles.find((s) => s.key === k).label)),

      h('div', {}, h('h2', {}, 'Model'),
        h('div', { class: 'models' }, models.map((m) =>
          h('button', { class: 'chip model' + (m.key === f.modelKey ? ' on' : ''), onclick: () => { f.modelKey = m.key; drawControls(); } },
            h('div', {}, m.label, h('small', {}, m.blurb)), h('span', { class: 'price' }, priceLabel(m)))))),

      model.aspects.length > 0 && f.mode === 'text' && h('div', {}, h('h2', {}, 'Aspect ratio'), seg(model.aspects, f.aspect, (v) => (f.aspect = v))),
      kind === 'video' && h('div', {}, h('h2', {}, 'Duration'), seg(model.durations, f.duration, (v) => (f.duration = v), (v) => `${v}s`)),
      kind === 'image' && (model.maxImages ?? 1) > 1 && h('div', {}, h('h2', {}, 'Images'), seg(Array.from({ length: model.maxImages }, (_, i) => i + 1), f.numImages, (v) => (f.numImages = v))),

      h('details', {},
        h('summary', {}, 'Advanced'),
        h('div', { class: 'row' },
          h('label', { class: 'field' }, h('span', {}, 'Negative prompt'), h('input', { type: 'text', value: f.negativePrompt, placeholder: 'blurry, text, watermark', oninput: (e) => (f.negativePrompt = e.target.value) })),
          h('label', { class: 'field', style: { maxWidth: '110px' } }, h('span', {}, 'Seed'), h('input', { type: 'number', min: 0, value: f.seed, placeholder: 'random', oninput: (e) => (f.seed = e.target.value) })))),

      genBtn,
      h('div', { class: 'cost-note' }, `≈ ${fmtUsd(cost)} · balance ${S.me.credits.toLocaleString()} credits${S.demo ? ' · demo: not charged by fal' : ''}`),
    ].filter(Boolean));
  };

  drawControls();
  refreshFeed(kind, feedGrid);
  return h('main', { class: 'create' }, controls, feed);
}

function imageDrop(f, redraw, label) {
  const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', style: { display: 'none' }, onchange: (e) => e.target.files[0] && load(e.target.files[0]) });
  const load = async (file) => {
    try {
      f.image = await resizeImage(file);
      f.source = null;
      redraw();
    } catch (e) {
      toast(e.message, true);
    }
  };
  const preview = f.image ?? f.source?.url;
  const zone = h(
    'div',
    {
      class: 'drop',
      tabindex: 0,
      onclick: () => input.click(),
      ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
      ondragleave: () => zone.classList.remove('over'),
      ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); },
      onpaste: (e) => { const it = [...e.clipboardData.items].find((i) => i.type.startsWith('image/')); if (it) load(it.getAsFile()); },
    },
    input,
    preview
      ? [h('img', { src: preview, alt: 'Input image' }),
         h('button', { class: 'icon-btn clear', onclick: (e) => { e.stopPropagation(); f.image = null; f.source = null; redraw(); } }, 'Remove')]
      : h('div', {}, h('b', {}, label), h('div', {}, 'Drop, paste or click to upload (PNG, JPEG, WebP)')),
  );
  return zone;
}

/** Downscale to ≤1600px and re-encode, so uploads stay small. */
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Use a PNG, JPEG or WebP image.'));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.92));
    };
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = URL.createObjectURL(file);
  });
}

async function submit(kind, btn, onDone) {
  const f = S.form[kind];
  if (!f.prompt.trim()) return toast('Write a prompt first.', true);
  if (f.mode === 'image' && !f.image && !f.source) return toast('Add an input image first.', true);
  S.submitting = true;
  btn.disabled = true;
  btn.textContent = 'Submitting…';
  try {
    const seed = f.seed === '' ? undefined : parseInt(f.seed, 10);
    const r = await api('/api/generations', {
      body: {
        modelKey: f.modelKey, prompt: f.prompt, aspect: f.aspect, negativePrompt: f.negativePrompt, seed: Number.isInteger(seed) ? seed : undefined,
        motion: f.motion, style: f.style, duration: f.duration, numImages: f.numImages,
        image: f.mode === 'image' ? f.image ?? undefined : undefined,
        source: f.mode === 'image' && !f.image && f.source ? { generationId: f.source.generationId, index: f.source.index } : undefined,
      },
    });
    setCredits(r.credits);
    toast(`Queued #${r.generation.id} · ${r.generation.cost} credits`);
    onDone();
  } catch (e) {
    toast(e.message, true);
  } finally {
    S.submitting = false;
    btn.disabled = false;
    btn.textContent = `Generate · ${estimate(kind)} credits`;
    const note = btn.nextElementSibling;
    if (note) note.textContent = `≈ ${fmtUsd(estimate(kind))} · balance ${S.me.credits.toLocaleString()} credits${S.demo ? ' · demo: not charged by fal' : ''}`;
  }
}

// ---------- feed / cards ----------
const signature = (g) => `${g.status}|${g.favorite}|${g.outputs.length}`;

/** Keyed render: only replaces cards whose state changed, so playing videos aren't reset. */
function renderGrid(grid, list, emptyText) {
  const existing = new Map([...grid.children].filter((c) => c.dataset.id).map((c) => [c.dataset.id, c]));
  if (!list.length) return grid.replaceChildren(h('div', { class: 'empty', style: { gridColumn: '1 / -1' } }, emptyText));
  const next = list.map((g) => {
    const old = existing.get(String(g.id));
    return old && old.dataset.sig === signature(g) ? old : card(g, () => grid.dispatchEvent(new Event('refresh')));
  });
  grid.replaceChildren(...next);
}

function schedulePoll(list, fn) {
  clearTimeout(S.pollTimer);
  if (list.some((g) => g.status === 'queued' || g.status === 'running')) S.pollTimer = setTimeout(fn, 3000);
}

async function refreshFeed(kind, grid) {
  if (!grid.dataset.bound) {
    grid.dataset.bound = '1';
    grid.addEventListener('refresh', () => refreshFeed(kind, grid));
  }
  try {
    const r = await api(`/api/generations?kind=${kind}&limit=40`);
    setCredits(r.credits);
    if (!grid.isConnected) return;
    renderGrid(grid, r.generations, kind === 'video' ? 'Nothing yet. Write a prompt, pick a camera move and hit Generate.' : 'Nothing yet. Describe an image and hit Generate.');
    schedulePoll(r.generations, () => refreshFeed(kind, grid));
  } catch (e) {
    toast(e.message, true);
  }
}

function media(o, { controls = false } = {}) {
  if (o.type === 'video') {
    const v = h('video', { src: o.url, muted: true, loop: true, playsInline: true, preload: 'metadata', controls });
    if (!controls) {
      v.addEventListener('mouseenter', () => v.play().catch(() => {}));
      v.addEventListener('mouseleave', () => v.pause());
    } else v.autoplay = true;
    return v;
  }
  return h('img', { src: o.url, alt: '', loading: 'lazy' });
}

function useAsInput(g, index, targetKind) {
  const f = S.form[targetKind];
  f.mode = 'image';
  f.image = null;
  f.source = { generationId: g.id, index, url: g.outputs[index].url };
  closeLightbox();
  location.hash = `#/${targetKind}`;
  if (route() === targetKind) render();
}

function reuse(g) {
  const f = S.form[g.kind];
  Object.assign(f, {
    prompt: g.prompt, modelKey: g.modelKey, mode: g.mode, aspect: g.params.aspect ?? f.aspect, negativePrompt: g.params.negativePrompt ?? '',
    seed: g.params.seed ?? '', style: g.params.style ?? 'none',
  });
  if (g.kind === 'video') Object.assign(f, { motion: g.params.motion ?? 'none', duration: g.params.duration ?? f.duration });
  else f.numImages = g.params.numImages ?? 1;
  if (g.mode === 'image' && g.sourceUrl) { f.image = null; f.source = null; toast('Settings copied. Add the input image again.'); }
  closeLightbox();
  location.hash = `#/${g.kind}`;
  if (route() === g.kind) render();
}

function actions(g, refresh, index = 0) {
  const done = g.status === 'completed';
  const out = g.outputs[index];
  const canUse = done && g.kind === 'image' && out?.type === 'image' && (!out.demo || S.demo);
  return h('div', { class: 'actions' },
    h('button', { class: 'fav' + (g.favorite ? ' on' : ''), title: 'Favorite', onclick: async (e) => { e.stopPropagation(); await api(`/api/generations/${g.id}/favorite`, { method: 'POST' }); refresh(); } }, g.favorite ? '★' : '☆'),
    done && out && h('a', { href: `${out.url}?download=1`, onclick: (e) => e.stopPropagation() }, 'Download'),
    canUse && h('button', { onclick: (e) => { e.stopPropagation(); useAsInput(g, index, 'video'); } }, 'Animate'),
    canUse && h('button', { onclick: (e) => { e.stopPropagation(); useAsInput(g, index, 'image'); } }, 'Edit'),
    h('button', { onclick: (e) => { e.stopPropagation(); reuse(g); } }, 'Reuse'),
    (done || g.status === 'failed') &&
      h('button', { onclick: async (e) => { e.stopPropagation(); if (!confirm('Delete this generation?')) return; try { await api(`/api/generations/${g.id}`, { method: 'DELETE' }); closeLightbox(); refresh(); } catch (ex) { toast(ex.message, true); } } }, 'Delete'),
  );
}

function card(g, refresh) {
  const aspect = (g.params.aspect ?? '16:9').replace(':', ' / ');
  let body;
  if (g.status === 'completed' && g.outputs.length) body = media(g.outputs[0]);
  else if (g.status === 'failed') body = h('div', { class: 'failed' }, 'Failed', h('small', {}, g.error ?? ''), h('small', {}, `${g.cost} credits refunded`));
  else body = h('div', { class: 'pending' }, h('div', { class: 'spinner' }), g.status === 'running' ? 'Generating…' : 'In queue…', h('small', {}, g.kind === 'video' ? 'Videos usually take 1–5 minutes' : 'Usually under a minute'));

  return h('article', { class: 'card', 'data-id': g.id, 'data-sig': signature(g) },
    h('div', { class: 'thumb', style: { aspectRatio: g.mode === 'text' ? aspect : '16 / 9' }, onclick: () => g.status === 'completed' && openLightbox(g, refresh) },
      body,
      h('span', { class: 'tag' }, g.kind === 'video' ? `${g.params.duration}s video` : 'image'),
      g.outputs.length > 1 && h('span', { class: 'count' }, `×${g.outputs.length}`)),
    h('div', { class: 'meta' },
      h('p', { title: g.prompt }, g.prompt),
      h('div', { class: 'info' }, `${g.modelLabel} · ${g.cost} cr · ${fmtDate(g.createdAt)}`),
      actions(g, refresh)));
}

// ---------- lightbox ----------
function closeLightbox() {
  document.querySelector('.lightbox')?.remove();
  document.removeEventListener('keydown', escClose);
}
const escClose = (e) => e.key === 'Escape' && closeLightbox();

function openLightbox(g, refresh) {
  closeLightbox();
  const motion = S.catalog.motions.find((m) => m.key === g.params.motion);
  const style = S.catalog.styles.find((s) => s.key === g.params.style);
  const rows = [
    ['Model', g.modelLabel],
    ['Mode', g.mode === 'text' ? 'From text' : 'From image'],
    g.kind === 'video' && ['Duration', `${g.params.duration}s`],
    motion && motion.key !== 'none' && ['Camera', motion.label],
    style && style.key !== 'none' && ['Style', style.label],
    g.mode === 'text' && ['Aspect', g.params.aspect],
    g.params.seed !== undefined && ['Seed', g.params.seed],
    g.params.negativePrompt && ['Negative', g.params.negativePrompt],
    ['Cost', `${g.cost} credits (≈ ${fmtUsd(g.cost)})`],
    ['Created', fmtDate(g.createdAt)],
    ['ID', `#${g.id} · ${g.provider}`],
  ].filter(Boolean);

  const box = h('div', { class: 'lightbox', onclick: (e) => e.target === box && closeLightbox() },
    h('div', { class: 'stage' }, g.outputs.map((o, i) => h('div', {}, media(o, { controls: true }), g.outputs.length > 1 && actions(g, refresh, i)))),
    h('aside', {},
      h('button', { class: 'icon-btn', style: { alignSelf: 'flex-end' }, onclick: closeLightbox }, 'Close ✕'),
      h('h2', {}, 'Prompt'),
      h('div', { class: 'lb-prompt' }, g.prompt),
      g.fullPrompt !== g.prompt && h('details', {}, h('summary', {}, 'Prompt sent to the model'), h('div', { class: 'lb-prompt' }, g.fullPrompt)),
      g.sourceUrl && h('div', {}, h('h2', {}, 'Input image'), h('img', { src: g.sourceUrl, alt: 'Input', style: { maxWidth: '100%', borderRadius: '8px' } })),
      h('dl', {}, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
      actions(g, refresh)));
  document.body.append(box);
  document.addEventListener('keydown', escClose);
}

// ---------- gallery ----------
function galleryView() {
  const filter = { kind: '', favorites: false, q: '' };
  const grid = h('div', { class: 'grid' });
  let items = [];
  const more = h('button', { class: 'btn ghost small', style: { margin: '18px auto', display: 'none' } }, 'Load more');

  const load = async (append = false) => {
    const p = new URLSearchParams({ limit: '40' });
    if (filter.kind) p.set('kind', filter.kind);
    if (filter.favorites) p.set('favorites', '1');
    if (filter.q) p.set('q', filter.q);
    if (append && items.length) p.set('before', items[items.length - 1].id);
    try {
      const r = await api(`/api/generations?${p}`);
      setCredits(r.credits);
      if (!grid.isConnected) return;
      items = append ? items.concat(r.generations) : r.generations;
      renderGrid(grid, items, 'No generations match.');
      more.style.display = r.generations.length === 40 ? 'flex' : 'none';
      if (!append) schedulePoll(items, () => load());
    } catch (e) {
      toast(e.message, true);
    }
  };
  grid.addEventListener('refresh', () => load());
  more.onclick = () => load(true);

  const kindSeg = h('div', { class: 'seg' });
  const drawKind = () =>
    kindSeg.replaceChildren(...[['', 'All'], ['video', 'Videos'], ['image', 'Images']].map(([k, l]) =>
      h('button', { class: filter.kind === k ? 'on' : '', onclick: () => { filter.kind = k; drawKind(); load(); } }, l)));
  drawKind();
  const favBtn = h('button', { class: 'chip', onclick: () => { filter.favorites = !filter.favorites; favBtn.classList.toggle('on', filter.favorites); load(); } }, '★ Favorites');
  let qTimer;
  const search = h('input', { type: 'text', placeholder: 'Search prompts…', oninput: (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { filter.q = e.target.value.trim(); load(); }, 300); } });

  setTimeout(() => load(), 0);
  return h('main', { class: 'page' },
    h('div', { class: 'feed-head' }, h('div', {}, h('h1', {}, 'Gallery'), h('p', { class: 'sub' }, 'Everything you have generated. Files are stored on this computer in studio/data.')),
      h('div', { class: 'filters' }, kindSeg, favBtn, search)),
    grid, more);
}

// ---------- credits ----------
function creditsView() {
  const main = h('main', { class: 'page', style: { maxWidth: '900px' } }, h('h1', {}, 'Credits'), h('p', { class: 'sub' }, 'Credits are a spending cap on this computer: 1 credit ≈ US$0.01 of fal.ai usage (estimated). Failed generations are refunded automatically. Your real bill is on fal.ai.'));
  api('/api/credits').then((r) => {
    setCredits(r.credits);
    main.append(
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('b', {}, r.credits.toLocaleString()), h('span', {}, `balance · ≈ ${fmtUsd(r.credits)}`)),
        h('div', { class: 'stat' }, h('b', {}, r.spent.toLocaleString()), h('span', {}, `spent · ≈ ${fmtUsd(r.spent)}`))),
      S.me.isAdmin && h('p', { class: 'sub' }, 'You are the admin: top up any account (including yours) on the ', h('a', { href: '#/admin' }, 'Admin'), ' page.'),
      h('div', { class: 'panel' },
        h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'What'), h('th', { style: { textAlign: 'right' } }, 'Credits'))),
          h('tbody', {}, r.ledger.length ? r.ledger.map((l) =>
            h('tr', {}, h('td', {}, fmtDate(l.createdAt)), h('td', {}, l.reason), h('td', { class: l.delta > 0 ? 'pos' : 'neg', style: { textAlign: 'right' } }, (l.delta > 0 ? '+' : '') + l.delta)))
            : h('tr', {}, h('td', { colspan: 3 }, 'No activity yet.'))))));
  }).catch((e) => toast(e.message, true));
  return main;
}

// ---------- admin ----------
function adminView() {
  const main = h('main', { class: 'page', style: { maxWidth: '1000px' } }, h('h1', {}, 'Admin'),
    h('p', { class: 'sub' }, S.demo ? 'Demo mode: set FAL_KEY in studio/.env and restart to generate for real.' : 'Connected to fal.ai.',
      ' To let other people sign up, set ALLOW_SIGNUP=true in studio/.env.'));
  const table = h('div', { class: 'panel' });
  main.append(table);
  const load = () => api('/api/admin/users').then(({ users }) => {
    table.replaceChildren(h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'User'), h('th', {}, 'Generations'), h('th', {}, 'Credits'), h('th', {}, 'Add / remove credits'))),
      h('tbody', {}, users.map((u) => {
        const amount = h('input', { type: 'number', placeholder: 'e.g. 500', style: { width: '110px' } });
        return h('tr', {},
          h('td', {}, u.name ? `${u.name} · ` : '', u.email, u.isAdmin ? ' (admin)' : ''),
          h('td', {}, u.generations),
          h('td', {}, u.credits.toLocaleString()),
          h('td', {}, h('div', { class: 'row', style: { alignItems: 'center' } }, amount,
            h('button', { class: 'btn small', onclick: async () => {
              try {
                const r = await api(`/api/admin/users/${u.id}/credits`, { body: { amount: parseInt(amount.value, 10) } });
                if (u.id === S.me.id) setCredits(r.user.credits);
                toast('Balance updated');
                load();
              } catch (e) { toast(e.message, true); }
            } }, 'Apply'))));
      }))));
  }).catch((e) => toast(e.message, true));
  load();
  return main;
}

boot().catch((e) => {
  document.getElementById('app').replaceChildren(h('div', { class: 'boot' }, `Could not start: ${e.message}`));
});
