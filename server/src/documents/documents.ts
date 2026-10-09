import type { Database } from '../db/index.js';

/** Extracts plain text from an uploaded file. PDF via pdf-parse; text/markdown as UTF-8. */
export async function extractText(buf: Buffer, mime: string, filename: string): Promise<string> {
  const lower = filename.toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
    // Import the library entry directly: the package index runs a debug self-test.
    const { default: pdf } = await import('pdf-parse/lib/pdf-parse.js');
    const r = await pdf(buf);
    return r.text;
  }
  if (mime.startsWith('text/') || /\.(txt|md|markdown|csv)$/.test(lower)) {
    return buf.toString('utf8');
  }
  throw new Error('Unsupported file type. Upload PDF, TXT or Markdown.');
}

/** Splits text into ~1200 character chunks on paragraph boundaries with overlap. */
export function chunkText(text: string, size = 1200, overlap = 150): string[] {
  const clean = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!clean) return [];
  const paras = clean.split(/\n\n/);
  const chunks: string[] = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + '\n\n' + p).length > size && cur) {
      chunks.push(cur.trim());
      cur = cur.slice(-overlap) + '\n\n' + p;
    } else {
      cur = cur ? cur + '\n\n' + p : p;
    }
    while (cur.length > size * 1.5) {
      chunks.push(cur.slice(0, size).trim());
      cur = cur.slice(size - overlap);
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

const tokenize = (s: string) =>
  (s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((w) => !STOP.has(w));
const STOP = new Set(
  'the and for are but not you all any can her was one our out his has had how its may new now old see two who did get let put say she too use that this with from they will what when your have more than then them into were been which their there about would these other could after first also only very في من على إلى عن أن هذا هذه التي الذي ما لا هو هي'.split(
    ' ',
  ),
);

/** BM25 ranking. Provider-independent (no embeddings needed), good enough for
 * per-learner notes and textbooks; can be swapped for vector search later. */
export function rankChunks<T extends { text: string }>(chunks: T[], query: string, k = 3): T[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.text));
  const avg = docs.reduce((a, d) => a + d.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  const N = docs.length;
  const scored = docs.map((d, i) => {
    const tf = new Map<string, number>();
    for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
    let s = 0;
    for (const w of q) {
      const f = tf.get(w) ?? 0;
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.length / avg))));
    }
    return { i, s };
  });
  return scored
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => chunks[x.i]);
}

export async function retrieveForUser(db: Database, userId: string, subject: string, query: string, k: number) {
  if (k <= 0) return [];
  const rows = await db
    .selectFrom('document_chunks')
    .innerJoin('documents', 'documents.id', 'document_chunks.document_id')
    .select(['document_chunks.document_id', 'document_chunks.idx', 'document_chunks.text', 'documents.filename'])
    .where('document_chunks.user_id', '=', userId)
    .where((eb) => eb.or([eb('documents.subject', 'is', null), eb('documents.subject', '=', subject)]))
    .limit(5000)
    .execute();
  return rankChunks(rows, query, k);
}
