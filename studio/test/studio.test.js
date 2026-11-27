import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { createFalProvider, extractMedia } from '../src/providers/fal.js';
import { createWorker } from '../src/worker.js';
import { composePrompt, findModel, MODELS } from '../src/models.js';
import { createPromptAi } from '../src/llm.js';

const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Boots an app on a random port and returns a cookie-keeping client. */
async function startStudio({ fal = null, promptAi = createPromptAi({ fal }), config = {} } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  const db = openDb(join(dataDir, 'studio.db'));
  const app = createApp({ db, fal, promptAi, dataDir, config: { startingCredits: 500, newUserCredits: 50, ...config } });
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const worker = createWorker({ db, fal, mediaDir: join(dataDir, 'media'), demoDelayMs: 0, log: { warn() {}, error() {} } });
  const client = () => {
    let cookie = '';
    return async (path, { method, body } = {}) => {
      const res = await fetch(base + path, {
        method: method ?? (body ? 'POST' : 'GET'),
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const type = res.headers.get('content-type') ?? '';
      return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
    };
  };
  return {
    db, dataDir, worker, client, baseUrl: base,
    async close() {
      await new Promise((r) => server.close(r));
      db.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

describe('accounts and credits', () => {
  let s;
  before(async () => (s = await startStudio()));
  after(() => s.close());

  test('first account is admin with starting credits; sign-up then closes', async () => {
    const a = s.client();
    const r = await a('/api/auth/register', { body: { email: 'Me@Example.com', password: 'longpassword', name: 'Me' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.user.isAdmin, true);
    assert.equal(r.body.user.credits, 500);
    assert.equal(r.body.user.email, 'me@example.com');

    const me = await a('/api/me');
    assert.equal(me.body.user.email, 'me@example.com');
    assert.equal(me.body.signupOpen, false);
    assert.equal(me.body.demo, true);

    const b = s.client();
    const r2 = await b('/api/auth/register', { body: { email: 'other@example.com', password: 'longpassword' } });
    assert.equal(r2.status, 403);
  });

  test('login, wrong password and logout', async () => {
    const c = s.client();
    assert.equal((await c('/api/auth/login', { body: { email: 'me@example.com', password: 'nope-nope' } })).status, 401);
    assert.equal((await c('/api/auth/login', { body: { email: 'me@example.com', password: 'longpassword' } })).status, 200);
    assert.equal((await c('/api/credits')).status, 200);
    await c('/api/auth/logout', { method: 'POST' });
    assert.equal((await c('/api/credits')).status, 401);
  });

  test('non-JSON (cross-site form style) posts are refused', async () => {
    const res = await fetch(s.baseUrl + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'email=me%40example.com&password=longpassword',
    });
    assert.equal(res.status, 415);
  });

  test('admin can top up; balance cannot go negative', async () => {
    const a = s.client();
    await a('/api/auth/login', { body: { email: 'me@example.com', password: 'longpassword' } });
    const r = await a('/api/admin/users/1/credits', { body: { amount: 250, note: 'test' } });
    assert.equal(r.body.user.credits, 750);
    assert.equal((await a('/api/admin/users/1/credits', { body: { amount: -10000 } })).status, 400);
    const ledger = (await a('/api/credits')).body.ledger;
    assert.match(ledger[0].reason, /Top-up by admin: test/);
  });
});

describe('demo generations', () => {
  let s, a;
  before(async () => {
    s = await startStudio({ config: { startingCredits: 200 } });
    a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
  });
  after(() => s.close());

  test('video: charges credits, completes, serves media', async () => {
    const r = await a('/api/generations', { body: { modelKey: 'hailuo-02', prompt: 'a cat surfing', motion: 'dolly-in', duration: 6 } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.generation.cost, 30); // 5 cr/s × 6s
    assert.equal(r.body.credits, 170);
    assert.match(r.body.generation.fullPrompt, /Camera: smooth dolly in/);

    await s.worker.tick();
    const g = (await a(`/api/generations/${r.body.generation.id}`)).body.generation;
    assert.equal(g.status, 'completed');
    const file = await a(g.outputs[0].url);
    assert.equal(file.status, 200);
    assert.match(file.body.toString(), /<svg/);
  });

  test('image with several outputs, favorite, filter, delete', async () => {
    const r = await a('/api/generations', { body: { modelKey: 'flux-dev', prompt: 'red fox', numImages: 3, style: 'anime' } });
    assert.equal(r.body.generation.cost, 9);
    await s.worker.tick();
    const id = r.body.generation.id;
    assert.equal((await a(`/api/generations/${id}`)).body.generation.outputs.length, 3);
    await a(`/api/generations/${id}/favorite`, { method: 'POST' });
    const favs = (await a('/api/generations?favorites=1')).body.generations;
    assert.deepEqual(favs.map((g) => g.id), [id]);
    assert.equal((await a('/api/generations?kind=image')).body.generations.length, 1);
    assert.equal((await a(`/api/generations/${id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await a(`/api/generations/${id}`)).status, 404);
  });

  test('image-to-video with upload; model without image mode is rejected', async () => {
    const r = await a('/api/generations', { body: { modelKey: 'kling-2.1-master', prompt: 'she smiles', image: PNG_1PX, duration: 5 } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.generation.mode, 'image');
    assert.equal((await a(r.body.generation.sourceUrl)).status, 200);

    const bad = await a('/api/generations', { body: { modelKey: 'flux-dev', prompt: 'x', image: PNG_1PX } });
    assert.equal(bad.status, 400);
    const needsImage = await a('/api/generations', { body: { modelKey: 'flux-kontext', prompt: 'x' } });
    assert.equal(needsImage.status, 400);
  });

  test('not enough credits → 402 and nothing charged', async () => {
    const before = (await a('/api/credits')).body.credits;
    const r = await a('/api/generations', { body: { modelKey: 'kling-2.1-master', prompt: 'expensive', duration: 10 } });
    assert.equal(r.status, 402);
    assert.equal((await a('/api/credits')).body.credits, before);
  });

  test('other users cannot see my generations', async () => {
    s.db.prepare("UPDATE users SET is_admin = 1").run();
    const other = s.client();
    // open sign-up by inserting directly is simpler than restarting with config
    const { hashPassword } = await import('../src/auth.js');
    s.db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run('b@example.com', hashPassword('longpassword'));
    await other('/api/auth/login', { body: { email: 'b@example.com', password: 'longpassword' } });
    assert.equal((await other('/api/generations/1')).status, 404);
    assert.equal((await other('/api/generations/1/media/0')).status, 404);
    assert.equal((await other('/api/generations')).body.generations.length, 0);
  });
});

describe('fal.ai flow (mocked HTTP)', () => {
  const calls = [];
  let statusQueue = [];
  let resultBody = { video: { url: 'https://v3.fal.media/files/out.mp4', content_type: 'video/mp4' } };
  let resultStatus = 200;
  const mockFetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method ?? 'GET', headers: opts.headers, body: opts.body && JSON.parse(opts.body) });
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (opts.method === 'POST') {
      return json(200, {
        request_id: 'req-1',
        status_url: 'https://queue.fal.run/fal-ai/kling-video/requests/req-1/status',
        response_url: 'https://queue.fal.run/fal-ai/kling-video/requests/req-1',
      });
    }
    if (url.endsWith('/status')) return json(200, { status: statusQueue.shift() ?? 'COMPLETED' });
    if (url.startsWith('https://queue.fal.run')) return json(resultStatus, resultBody);
    return new Response(Buffer.from('FAKE-MP4'), { status: 200, headers: { 'content-type': 'video/mp4' } });
  };

  let s, a;
  before(async () => {
    s = await startStudio({ fal: createFalProvider({ key: 'test-key', fetchImpl: mockFetch }) });
    a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
  });
  after(() => s.close());

  test('submits mapped input, polls, downloads the result', async () => {
    statusQueue = ['IN_QUEUE', 'IN_PROGRESS'];
    const r = await a('/api/generations', { body: { modelKey: 'kling-2.1-master', prompt: 'a dragon', motion: 'orbit-left', aspect: '9:16', duration: 5 } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const submit = calls[0];
    assert.equal(submit.url, 'https://queue.fal.run/fal-ai/kling-video/v2.1/master/text-to-video');
    assert.equal(submit.headers.Authorization, 'Key test-key');
    assert.deepEqual(submit.body, { prompt: 'a dragon. Camera: camera orbits counter-clockwise around the subject', duration: '5', aspect_ratio: '9:16' });

    const id = r.body.generation.id;
    await s.worker.tick();
    assert.equal((await a(`/api/generations/${id}`)).body.generation.status, 'queued');
    await s.worker.tick();
    assert.equal((await a(`/api/generations/${id}`)).body.generation.status, 'running');
    await s.worker.tick();
    const g = (await a(`/api/generations/${id}`)).body.generation;
    assert.equal(g.status, 'completed');
    assert.equal(g.outputs[0].type, 'video');
    assert.ok(existsSync(join(s.dataDir, 'media', `${id}-0.mp4`)));
    assert.equal(readFileSync(join(s.dataDir, 'media', `${id}-0.mp4`), 'utf8'), 'FAKE-MP4');
    // the media download must NOT carry the API key
    assert.equal(calls.at(-1).headers, undefined);
  });

  test('image-to-video sends the image as a data URI', async () => {
    calls.length = 0;
    const r = await a('/api/generations', { body: { modelKey: 'kling-2.1-master', prompt: 'wave', image: PNG_1PX, duration: 5 } });
    assert.equal(r.status, 201);
    assert.equal(calls[0].url, 'https://queue.fal.run/fal-ai/kling-video/v2.1/master/image-to-video');
    assert.match(calls[0].body.image_url, /^data:image\/png;base64,/);
    assert.equal(calls[0].body.aspect_ratio, undefined);
    await s.worker.tick();
  });

  test('a failed model run refunds the credits', async () => {
    const before = (await a('/api/credits')).body.credits;
    resultStatus = 422;
    resultBody = { detail: [{ msg: 'Content flagged' }] };
    const r = await a('/api/generations', { body: { modelKey: 'hailuo-02', prompt: 'x', duration: 6 } });
    assert.equal((await a('/api/credits')).body.credits, before - 30);
    await s.worker.tick();
    const g = (await a(`/api/generations/${r.body.generation.id}`)).body.generation;
    assert.equal(g.status, 'failed');
    assert.equal(g.error, 'Content flagged');
    assert.equal((await a('/api/credits')).body.credits, before);
  });

  test('provider refuses to send the key to a non-fal URL', async () => {
    const fal = createFalProvider({ key: 'k', fetchImpl: mockFetch });
    await assert.rejects(fal.status('https://evil.example.com/status'), /Unexpected fal.ai URL/);
  });
});

describe('helpers', () => {
  test('extractMedia handles common output shapes', () => {
    assert.deepEqual(extractMedia({ images: [{ url: 'https://a/1.png' }, { url: 'https://a/2.png' }] }).map((m) => m.type), ['image', 'image']);
    assert.equal(extractMedia({ video: { url: 'https://a/v.mp4' } })[0].type, 'video');
    assert.equal(extractMedia({ data: { output: { file: { url: 'https://a/x.webm' } } } })[0].type, 'video');
    assert.equal(extractMedia({ nothing: true }).length, 0);
  });

  test('every model maps a prompt into its input', () => {
    for (const m of MODELS.filter((x) => !x.tool)) {
      for (const mode of Object.keys(m.endpoints)) {
        const input = m.input({ prompt: 'p', aspect: m.aspects[0], duration: m.durations?.[0], numImages: 1, image: mode === 'image' ? PNG_1PX : undefined });
        assert.equal(input.prompt, 'p', m.key);
        if (mode === 'image') assert.equal(input.image_url, PNG_1PX, m.key);
      }
    }
    assert.equal(findModel('veo3-fast').input({ prompt: 'p', duration: 8, aspect: '16:9' }).duration, '8s');
    assert.equal(composePrompt({ prompt: ' hi ', motion: 'none', style: 'none' }), 'hi');
  });
});

describe('prompt AI', () => {
  const claudeCalls = [];
  let claudeReply = { stop_reason: 'end_turn', content: [{ type: 'text', text: '"A weathered astronaut trudges across crimson dunes at golden hour."' }] };
  const fakeClaude = { beta: { messages: { create: async (args) => (claudeCalls.push(args), claudeReply) } } };

  test('offline rules are free and need no key', async () => {
    const s = await startStudio();
    const a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
    const before = (await a('/api/credits')).body.credits;
    const r = await a('/api/prompt/enhance', { body: { prompt: 'cat on a roof', kind: 'video' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.provider, 'local');
    assert.match(r.body.prompt, /^cat on a roof\. Cinematic shot/);
    assert.equal((await a('/api/credits')).body.credits, before);
    assert.equal((await a('/api/prompt/describe', { body: { image: PNG_1PX } })).status, 400);
    assert.ok((await a('/api/prompt/ideas?kind=image')).body.ideas.length > 5);
    await s.close();
  });

  test('Claude: right request, 1 credit, refusal refunded', async () => {
    const s = await startStudio({ promptAi: createPromptAi({ anthropicClient: fakeClaude }) });
    const a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
    const before = (await a('/api/credits')).body.credits;

    const r = await a('/api/prompt/enhance', { body: { prompt: 'astronaut desert', kind: 'video', mode: 'text', motion: 'orbit-left' } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.provider, 'claude');
    assert.equal(r.body.prompt, 'A weathered astronaut trudges across crimson dunes at golden hour.');
    assert.equal(r.body.credits, before - 1);
    const call = claudeCalls[0];
    assert.equal(call.model, 'claude-opus-5-5');
    assert.equal(call.fallbacks, 'default');
    assert.deepEqual(call.betas, ['server-side-fallback-2026-07-01']);
    assert.match(call.messages[0].content, /camera preset: orbit-left/);

    const d = await a('/api/prompt/describe', { body: { image: PNG_1PX, forVideo: true } });
    assert.equal(d.status, 200);
    const img = claudeCalls[1].messages[0].content[0];
    assert.equal(img.type, 'image');
    assert.equal(img.source.media_type, 'image/png');

    claudeReply = { stop_reason: 'refusal', content: [] };
    const bal = (await a('/api/credits')).body.credits;
    const refused = await a('/api/prompt/enhance', { body: { prompt: 'x', kind: 'image' } });
    assert.equal(refused.status, 422);
    assert.equal((await a('/api/credits')).body.credits, bal);
    await s.close();
  });

  test('fal LLM and the admin provider setting', async () => {
    const calls = [];
    const fetchImpl = async (url, opts) => {
      calls.push({ url, body: JSON.parse(opts.body) });
      return new Response(JSON.stringify({ output: 'Improved by fal' }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const fal = createFalProvider({ key: 'k', fetchImpl });
    const s = await startStudio({ fal, promptAi: createPromptAi({ fal, anthropicClient: fakeClaude }) });
    const a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
    assert.equal((await a('/api/me')).body.promptAi.active, 'claude'); // auto prefers Claude
    const set = await a('/api/admin/settings', { body: { promptAi: 'fal' } });
    assert.equal(set.body.promptAi.active, 'fal');
    const r = await a('/api/prompt/enhance', { body: { prompt: 'x', kind: 'image' } });
    assert.equal(r.body.prompt, 'Improved by fal');
    assert.equal(calls[0].url, 'https://fal.run/fal-ai/any-llm');
    assert.ok(calls[0].body.system_prompt.length > 50);
    assert.equal((await a('/api/admin/settings', { body: { promptAi: 'nope' } })).status, 400);
    await s.close();
  });
});

describe('first + last frame and upscale (mocked fal)', () => {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, method: opts.method ?? 'GET', body: opts.body && JSON.parse(opts.body) });
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (opts.method === 'POST') {
      const kind = /flux|clarity|imagen/.test(url) ? 'img' : 'vid';
      return json({ request_id: `${kind}${calls.length}`, status_url: `https://queue.fal.run/x/requests/${kind}${calls.length}/status`, response_url: `https://queue.fal.run/x/requests/${kind}${calls.length}` });
    }
    if (url.endsWith('/status')) return json({ status: 'COMPLETED' });
    if (url.startsWith('https://queue.fal.run')) return json(url.includes('/img') ? { images: [{ url: 'https://v3.fal.media/files/a.png' }] } : { video: { url: 'https://v3.fal.media/files/a.mp4' } });
    return new Response(Buffer.from('BYTES'), { status: 200, headers: { 'content-type': url.endsWith('.png') ? 'image/png' : 'video/mp4' } });
  };
  let s, a;
  before(async () => {
    s = await startStudio({ fal: createFalProvider({ key: 'k', fetchImpl }), config: { startingCredits: 5000 } });
    a = s.client();
    await a('/api/auth/register', { body: { email: 'me@example.com', password: 'longpassword' } });
  });
  after(() => s.close());

  test('Kling Pro sends start and tail frames; Veo uses first/last frame fields', async () => {
    calls.length = 0;
    const r = await a('/api/generations', { body: { mode: 'frames', modelKey: 'kling-2.1-pro', prompt: 'seed to tree', image: PNG_1PX, endImage: PNG_1PX, duration: 5 } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.generation.mode, 'frames');
    assert.ok(r.body.generation.endUrl);
    assert.match(calls[0].body.image_url, /^data:image\/png/);
    assert.match(calls[0].body.tail_image_url, /^data:image\/png/);
    assert.equal((await a(r.body.generation.endUrl)).status, 200);

    calls.length = 0;
    const v = await a('/api/generations', { body: { mode: 'frames', modelKey: 'veo3-fast', prompt: 'x', image: PNG_1PX, endImage: PNG_1PX } });
    assert.equal(calls[0].url, 'https://queue.fal.run/fal-ai/veo3.1/fast/first-last-frame-to-video');
    assert.ok(calls[0].body.first_frame_url && calls[0].body.last_frame_url);
    assert.equal(calls[0].body.image_url, undefined);
    assert.equal(v.status, 201);

    const missing = await a('/api/generations', { body: { mode: 'frames', modelKey: 'kling-2.1-pro', prompt: 'x', image: PNG_1PX } });
    assert.equal(missing.status, 400);
    const unsupported = await a('/api/generations', { body: { mode: 'frames', modelKey: 'hailuo-02', prompt: 'x', image: PNG_1PX, endImage: PNG_1PX } });
    assert.equal(unsupported.status, 400);
  });

  test('upscale an image and a video', async () => {
    const img = await a('/api/generations', { body: { modelKey: 'flux-dev', prompt: 'fox' } });
    const vid = await a('/api/generations', { body: { modelKey: 'hailuo-02', prompt: 'fox runs', duration: 6 } });
    await s.worker.tick();

    calls.length = 0;
    const ui = await a(`/api/generations/${img.body.generation.id}/upscale`, { body: { index: 0 } });
    assert.equal(ui.status, 201, JSON.stringify(ui.body));
    assert.equal(ui.body.generation.mode, 'upscale');
    assert.equal(ui.body.generation.cost, 5);
    assert.equal(calls[0].url, 'https://queue.fal.run/fal-ai/clarity-upscaler');
    assert.match(calls[0].body.image_url, /^data:image\/png;base64,/);

    calls.length = 0;
    const uv = await a(`/api/generations/${vid.body.generation.id}/upscale`, { body: {} });
    assert.equal(uv.status, 201, JSON.stringify(uv.body));
    assert.equal(uv.body.generation.cost, 18); // 3/s × 6s
    assert.equal(calls[0].url, 'https://queue.fal.run/fal-ai/video-upscaler');
    assert.equal(calls[0].body.video_url, 'https://v3.fal.media/files/a.mp4');

    await s.worker.tick();
    assert.equal((await a(`/api/generations/${ui.body.generation.id}/upscale`, { body: {} })).status, 400); // no double upscale
  });
});

test('ADMIN_EMAIL reserves the first account for the owner', async () => {
  const s = await startStudio({ config: { adminEmail: 'Owner@Example.com' } });
  const a = s.client();
  assert.equal((await a('/api/auth/register', { body: { email: 'stranger@example.com', password: 'longpassword' } })).status, 403);
  const ok = await a('/api/auth/register', { body: { email: 'owner@example.com', password: 'longpassword' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.user.isAdmin, true);
  assert.equal((await a('/api/health')).status, 200);
  await s.close();
});
