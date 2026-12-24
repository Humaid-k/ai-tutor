// Offline support: answer from the saved copy at once, and refresh that copy in the background.
// A published update therefore shows the second time the game is opened.
const CACHE = 'hudhud-game';
const FILES = [
  './', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/art.js', 'js/data.js', 'js/device.js', 'js/logic.js', 'js/voice.js', 'js/sfx.js', 'js/fx.js',
  'voice/ar.mp3', 'voice/en.mp3', 'voice/sfx.mp3',
  'fonts/baloo-arabic.woff2', 'fonts/baloo-latin.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(async (r) => {
      if (r.ok) await cache.put(key, r.clone());
      return r;
    });
    if (!saved || url.searchParams.has('fresh')) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return saved;
  })());
});
