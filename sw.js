// Dzięki temu plikowi aplikacja działa bez internetu.
// Najpierw próbuje pobrać świeżą wersję, a gdy sieci nie ma (albo jest wolna), bierze zapisaną kopię.
const CACHE = 'slad-v1';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'fonts/inter-latin-wght-normal.woff2', 'fonts/inter-latin-ext-wght-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Inne aplikacje pod tym samym adresem mają swoje kopie, więc usuwamy tylko stare wersje Śladu.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('slad-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request.url, { cache: 'no-cache' }).then((r) => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    });
    if (!saved) return network;
    const slow = new Promise((done) => setTimeout(() => done(saved), 2500));
    return Promise.race([network.then((r) => (r.ok ? r : saved)).catch(() => saved), slow]);
  })());
});
