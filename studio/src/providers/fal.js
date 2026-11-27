// Minimal client for fal.ai's queue API (https://docs.fal.ai/model-apis/model-endpoints/queue).
//   POST {base}/{endpoint}            -> { request_id, status_url, response_url }
//   GET  status_url                   -> { status: IN_QUEUE | IN_PROGRESS | COMPLETED }
//   GET  response_url                 -> model output (e.g. { video: { url } } or { images: [{ url }] })

export const FAL_QUEUE_URL = 'https://queue.fal.run';

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { detail: text.slice(0, 500) };
  }
}

function errorMessage(body, status) {
  const d = body?.detail ?? body?.error ?? body?.message;
  if (Array.isArray(d)) return d.map((x) => x?.msg ?? JSON.stringify(x)).join('; ');
  if (typeof d === 'string') return d;
  if (d) return JSON.stringify(d);
  return `fal.ai request failed (HTTP ${status})`;
}

export const FAL_RUN_URL = 'https://fal.run';

export function createFalProvider({ key, baseUrl = FAL_QUEUE_URL, runUrl = FAL_RUN_URL, fetchImpl = fetch }) {
  const headers = { Authorization: `Key ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' };

  // Never send the API key anywhere other than fal's queue host.
  const assertFalUrl = (url) => {
    if (typeof url !== 'string' || !url.startsWith(baseUrl + '/')) throw new Error(`Unexpected fal.ai URL: ${url}`);
  };

  return {
    name: 'fal',
    /** Synchronous call for fast endpoints (e.g. the LLMs used for prompt help). */
    async run(endpoint, input) {
      const res = await fetchImpl(`${runUrl}/${endpoint}`, { method: 'POST', headers, body: JSON.stringify(input), signal: AbortSignal.timeout(90_000) });
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(body, res.status));
      return body;
    },
    async submit(endpoint, input) {
      const res = await fetchImpl(`${baseUrl}/${endpoint}`, { method: 'POST', headers, body: JSON.stringify(input) });
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(body, res.status));
      const base = `${baseUrl}/${endpoint}/requests/${body.request_id}`;
      return {
        requestId: body.request_id,
        statusUrl: body.status_url ?? `${base}/status`,
        responseUrl: body.response_url ?? base,
      };
    },
    async status(statusUrl) {
      assertFalUrl(statusUrl);
      const res = await fetchImpl(statusUrl, { headers });
      const body = await readJson(res);
      if (!res.ok && res.status !== 202) throw new Error(errorMessage(body, res.status));
      return { status: body.status, error: body.error ?? null };
    },
    async result(responseUrl) {
      assertFalUrl(responseUrl);
      const res = await fetchImpl(responseUrl, { headers });
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(body, res.status));
      return body;
    },
    async download(url) {
      if (!/^https?:\/\//.test(url)) throw new Error('Unsupported media URL');
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`Could not download result (HTTP ${res.status})`);
      return { buffer: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? '' };
    },
  };
}

const VIDEO_EXT = /\.(mp4|webm|mov)(\?|$)/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)(\?|$)/i;

/** Pull media files out of a model's output, whatever shape it uses. */
export function extractMedia(output) {
  const found = [];
  const seen = new Set();
  const add = (type, file) => {
    if (file?.url && !seen.has(file.url)) {
      seen.add(file.url);
      found.push({ type, url: file.url, contentType: file.content_type ?? null });
    }
  };
  if (output?.video) add('video', output.video);
  for (const v of output?.videos ?? []) add('video', v);
  if (output?.image) add('image', output.image);
  for (const i of output?.images ?? []) add('image', i);
  if (found.length) return found;

  // Fallback: walk the object for anything that looks like a media file.
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.url === 'string') {
      const ct = node.content_type ?? '';
      if (ct.startsWith('video/') || VIDEO_EXT.test(node.url)) add('video', node);
      else if (ct.startsWith('image/') || IMAGE_EXT.test(node.url)) add('image', node);
    }
    for (const v of Object.values(node)) walk(v);
  };
  walk(output);
  return found;
}
