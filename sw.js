/* ARISE service worker: offline app shell. Bump VERSION when files change. */
const VERSION = 'arise-v1';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon.svg',
  'js/data.js', 'js/engine.js', 'js/config.js', 'js/cloud.js', 'js/ui.js', 'vendor/supabase.js',
  'fonts/rajdhani-500.woff2', 'fonts/rajdhani-600.woff2', 'fonts/rajdhani-700.woff2',
  'fonts/inter-400.woff2', 'fonts/inter-500.woff2', 'fonts/inter-600.woff2', 'fonts/inter-700.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Stale-while-revalidate: answer instantly from the device cache (works offline),
// refresh the cache in the background so the next launch gets updates.
// Requests to other origins (Supabase API, GitHub avatars) pass straight through.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  // The app page itself, with or without ?code= (OAuth return) or ?add= (invite link).
  const isShell = req.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html');
  const key = isShell ? './' : req;
  e.respondWith(
    caches.open(VERSION).then(async cache => {
      const cached = await cache.match(key);
      const network = fetch(req)
        .then(res => { if (res.ok && !url.search) cache.put(key, res.clone()); return res; })
        .catch(() => null);
      if (cached) { e.waitUntil(network); return cached; }
      return (await network) || (isShell ? cache.match('index.html') : Response.error());
    })
  );
});
