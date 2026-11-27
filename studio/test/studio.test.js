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

const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Boots an app on a random port and returns a cookie-keeping client. */
async function startStudio({ fal = null, config = {} } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  const db = openDb(join(dataDir, 'studio.db'));
  const app = createApp({ db, fal, dataDir, config: { startingCredits: 500, newUserCredits: 50, ...config } });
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
    for (const m of MODELS) {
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
