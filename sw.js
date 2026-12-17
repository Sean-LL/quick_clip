/* quick_clip service worker — precache the static app, then serve the cache instantly
   while refreshing it in the background, so the installed app still picks up site updates. */

const CACHE = 'quick-clip-v1';

const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'src/placeholders.js',
  'src/seed.js',
  'src/app.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Refresh the cache in the background no matter what; only a cache miss waits for the network.
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })
    .catch(() => null);

  event.respondWith(
    // ignoreSearch: Chrome launches installed apps with extra query params (e.g. ?source=pwa).
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        event.waitUntil(refresh);
        return cached;
      }
      return refresh.then((response) => response || Response.error());
    })
  );
});
