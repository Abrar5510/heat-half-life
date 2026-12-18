// Offline shell: serve the app from cache and refresh it in the background (stale-while-revalidate).
// Weather calls go to other origins and are not cached here; "Save this plan" stores the forecast instead.
const CACHE = 'hhl-v1';
const SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg',
  'src/app.js', 'src/weather.js',
  'src/ui/format.js', 'src/ui/chart.js', 'src/ui/views.js', 'src/ui/setup.js',
  'src/engine/iso11079.js', 'src/engine/shelter.js', 'src/engine/windchill.js',
  'src/engine/gear.js', 'src/engine/body.js', 'src/engine/scenario.js',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(request, { ignoreSearch: true });
      const refresh = fetch(request).then(res => {
        if (res.ok) cache.put(request, res.clone());
        return res;
      });
      if (cached) {
        refresh.catch(() => {}); // offline: the cached copy is enough
        return cached;
      }
      return refresh;
    }),
  );
});
