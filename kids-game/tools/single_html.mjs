// Builds the whole game as one HTML file that opens without a server or internet:
//   npm run html   →  dist/hudhud.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url).pathname;
const read = (f, as = 'utf8') => readFileSync(`${root}public/${f}`, as);
const data = (f, type) => `data:${type};base64,${read(f, 'base64')}`;
const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`Expected exactly once: ${from}`);
  return text.replace(from, () => to);
};

let js = execFileSync('npx', ['--yes', 'esbuild@0.25', 'public/js/app.js', '--bundle', '--format=iife', '--charset=utf8', '--target=es2021'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 });
// The recordings are inside the page, so nothing is fetched.
js = swap(js, 'fetch(url).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(r.status))',
  "Promise.resolve().then(() => Uint8Array.from(atob(document.getElementById(url.match(/(\\w+)\\.mp3/)[1] + '-pack').textContent), (c) => c.charCodeAt(0)).buffer)");
// A saved file can be neither installed nor cached as an app.
js = swap(js, 'var canInstall = () => !framed && !installed()', 'var canInstall = () => false');
js = swap(js, '!framed && "serviceWorker" in navigator', 'false');

const css = read('css/style.css').replace(/url\(\.\.\/(fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(${data(f, 'font/woff2')})`);
let html = read('index.html').replace(/<link rel="(manifest|preload)".*\n|<meta name="claude:search".*\n/g, '');
html = swap(html, 'icons/icon-192.png', data('icons/icon-192.png', 'image/png'));
html = swap(html, 'icons/apple-180.png', data('icons/apple-180.png', 'image/png'));
html = swap(html, '<link rel="stylesheet" href="css/style.css">', `<!--\n${read('voice/LICENSE.txt')}-->\n<style>\n${css}</style>`);
html = swap(html, '<script type="module" src="js/app.js"></script>',
  `${['ar', 'en', 'sfx'].map((p) => `<script type="text/plain" id="${p}-pack">${read(`voice/${p}.mp3`, 'base64')}</script>`).join('\n')}\n<script>\n${js}</script>`);

mkdirSync(`${root}dist`, { recursive: true });
writeFileSync(`${root}dist/hudhud.html`, html);
console.log(`dist/hudhud.html ${(html.length / 1e6).toFixed(1)} MB`);
