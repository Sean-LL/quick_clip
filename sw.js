/* quick_clip service worker — precache the static app, then serve the cache instantly
   while refreshing it in the background, so the installed app still picks up site updates.

   Deploys are atomic: bump CACHE (v2 → v3 → …) whenever any site file changes. The changed
   sw.js reinstalls and reprecaches the whole bundle into a fresh cache in one go. Updating
   the old cache in place once shipped a mixed bundle (HTML with the theme button, JS without
   its click handler), which made the button dead inside installed apps — don't go back to
   relying on per-asset background refresh to roll out changes. */

// CACHE_PREFIX scopes cleanup to this app's caches: Cache Storage is per-origin, and other
// apps on the same origin (e.g. /countdown-days/) keep their own prefixed caches.
const CACHE_PREFIX = 'quick-clip-';
const CACHE = CACHE_PREFIX + 'v6';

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
  // Take over from the old SW now instead of waiting for every tab/app window to close.
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        ASSETS.map((asset) =>
          // cache: 'reload' — fetch fresh from the origin. addAll's default can serve
          // GitHub Pages' HTTP cache (max-age=600), precaching a minutes-stale copy.
          fetch(asset, { cache: 'reload' }).then((response) => {
            if (!response.ok) throw new Error(`precache failed: ${asset} (${response.status})`);
            return cache.put(asset, response);
          }),
        ),
      ),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(), // control already-open pages immediately
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys.filter((key) => key !== CACHE && key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key)),
          ),
        ),
    ]),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Refresh the cache in the background no matter what; only a cache miss waits for the network.
  // cache: 'no-cache' so the refresh revalidates with the origin instead of recycling the
  // HTTP cache's possibly minutes-stale copy (GitHub Pages sends max-age=600).
  const refresh = fetch(request, { cache: 'no-cache' })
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
