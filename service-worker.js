/* Service worker — caches ONLY this site's own public files (same origin). [build B: takeover test]
   Cloudinary / Firebase / Google Fonts are cross-origin and are deliberately NOT touched here:
   the browser's normal HTTP cache handles them, and no CORS/caching policy was verified for opaque copies. */
const CACHE = 'anwar-shell-v230';
const SHELL = ['./', './index.html', './boot.js','./hash-route.js', './install.js', './fullscreen.js', './admin.js', './firebase-app.js', './kiosk-app.js', './enhancements.css', './enhancements.js', './design-system.css', './overnight-fixes.css', './manifest.webmanifest', './img/logo-256.webp', './img/favicon-96.png', './menu.json', './pages.json'];
const NETWORK_TIMEOUT_MS = 4000; // slow connection: fall back to the cached copy instead of waiting forever

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // one missing optional file must not make the whole install fail
      .then(cache => Promise.all(SHELL.map(u => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Never store anything the server marked private / no-store, or anything that is not a plain successful response.
function cacheable(res) {
  if (!res || !res.ok || res.status !== 200 || res.type !== 'basic') return false;
  const cc = (res.headers.get('Cache-Control') || '').toLowerCase();
  return !/no-store|private/.test(cc);
}

// Keep one entry per file: a new ?v=… replaces the old one instead of piling up release after release.
async function putFresh(req, res) {
  const cache = await caches.open(CACHE);
  const url = new URL(req.url);
  const old = await cache.keys();
  await Promise.all(old.filter(k => {
    const u = new URL(k.url);
    return u.pathname === url.pathname && u.search !== url.search;
  }).map(k => cache.delete(k)));
  await cache.put(req, res);
}

function networkFirst(req, event) {
  return new Promise(resolve => {
    let settled = false;
    /* مطابقة بالظبط بس: ملفات التطبيق متنسخة بـ?v= لكل بناء، ولازم ما نخدمش نسخة
       من بناء قديم تحت رابط بناء جديد — ده اللي كان بيسيب جهاز على كود قديم
       مع HTML جديد (Moo, Dec 13). البديل القديم بـignoreSearch كان بيعمل كده بالظبط. */
    const fromCache = () => caches.match(req, { ignoreSearch: false });
    const timer = setTimeout(() => {
      fromCache().then(c => { if (c && !settled) { settled = true; resolve(c); } });
    }, NETWORK_TIMEOUT_MS);
    fetch(req).then(res => {
      clearTimeout(timer);
      if (cacheable(res)) event.waitUntil(putFresh(req, res.clone()));
      if (!settled) { settled = true; resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      fromCache().then(c => { if (!settled) { settled = true; resolve(c || Response.error()); } });
    });
  });
}

function staleWhileRevalidate(req, event) {
  return caches.match(req).then(cached => {
    const network = fetch(req).then(res => {
      if (cacheable(res)) event.waitUntil(putFresh(req, res.clone()));
      return res;
    }).catch(() => cached);
    return cached || network;
  });
}

// Navigations: no timer, no cached fallback unless the request actually fails.
function networkStrict(req, event) {
  return fetch(req).then(res => {
    if (cacheable(res)) event.waitUntil(putFresh(req, res.clone()));
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: false })
    .then(c => c || caches.match(new URL(req.url).pathname, { ignoreSearch: true }))
    .then(c => c || Response.error()));
}

// A page that finds a worker already waiting asks it to take over immediately.
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;       // Cloudinary, Firebase, fonts: never cached here
  if (url.pathname.startsWith('/__/')) return;           // Firebase Hosting reserved paths (auth helpers)

  // Navigations: network first with NO timeout fallback. A slow connection must never be served
  // an old index.html that points at files we already replaced or deleted; the cache is only for offline.
  if (req.mode === 'navigate' || url.pathname.endsWith('/')) {
    event.respondWith(networkStrict(req, event));
    return;
  }
  // App code AND stylesheets: network first, cached copy only when offline or very slow.
  // CSS used to be stale-while-revalidate, which is exactly how an old stylesheet kept pairing
  // with new HTML on a device (the mixed branches page). A stylesheet is never worth serving stale.
  const isAppFile = /\.(html|js|webmanifest|css)$/.test(url.pathname);
  event.respondWith(isAppFile ? networkFirst(req, event) : staleWhileRevalidate(req, event));
});


