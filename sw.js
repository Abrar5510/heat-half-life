// Offline shell, network first: online you always get the current app (never a mix of old and new files);
// with no signal you get the cached copy.
// Weather calls go to other origins and are not cached here; "Save this plan" stores the forecast instead.
const CACHE = 'hhl-v8';
const SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg',
  'assets/texture/snow.jpg', 'assets/fonts/barlow-400.woff2', 'assets/fonts/barlow-600.woff2',
  'src/app.js', 'src/weather.js',
  'src/ui/format.js', 'src/ui/chart.js', 'src/ui/views.js', 'src/ui/setup.js', 'src/ui/actions.js',
  'src/engine/iso11079.js', 'src/engine/shelter.js', 'src/engine/windchill.js',
  'src/engine/gear.js', 'src/engine/body.js', 'src/engine/scenario.js', 'src/engine/leave.js',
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
      try {
        const res = await fetch(request, { cache: 'no-cache' });
        if (res.ok) cache.put(request, res.clone());
        return res;
      } catch (err) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        throw err;
      }
    }),
  );
});
