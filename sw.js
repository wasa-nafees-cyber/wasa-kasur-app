/* WASA service worker (v13, Cloudflare edition)
   - HTML/JS app files: network first (updates reach phones), saved copy when offline.
   - CDN libraries/fonts: saved copy, refreshed in the background.
   - API calls (the Worker), private files, map tiles are NEVER cached or touched here.
   Bump CACHE_NAME on every release. */
const CACHE_NAME = 'wasa-pwa-v74-cloudflare';
const PAGES = ['./', './officer-app.html', './admin-panel.html', './admin.js', './admin2.js', './admin3.js', './admin4.js', './admin5.js', './admin6.js', './admin7.js', './admin8.js', './admin9.js', './admin10.js', './admin11.js', './admin12.js', './admin13.js', './admin14.js', './admin15.js', './admin16.js', './admin17.js', './admin18.js', './admin19.js', './admin20.js', './admin21.js', './admin22.js', './admin23.js', './admin24.js', './admin25.js', './admin26.js', './admin27.js', './admin28.js', './admin29.js', './receipt.js', './gmaps.js', './calls.js', './bill.js', './login-bg-m.jpg', './brand.js', './icon-192.png', './icon-512.png', './pptxgen.bundle.js', './officer-theme.css', './officer-pro.css', './mono.css', './responsive.css', './responsive.js', './login-bg.jpg', './manifest.json', './polish.css', './stripe.css', './pweye.js', './api.js', './config.js', './theme.css', './theme.js', './manifest.json'];
const LIBS = [
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => Promise.all(PAGES.concat(LIBS).map((u) => cache.add(u).catch(() => null)))));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : null)))));
  self.clients.claim();
});
function isAppFile(req, url) {
  return req.mode === 'navigate' || /\.(html|js|json)$/.test(url.pathname) || url.pathname.endsWith('/');
}
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url; try { url = new URL(req.url); } catch (_) { return; }
  const same = url.origin === self.location.origin;
  if (!same && !CDN_HOSTS.includes(url.hostname)) return; // API Worker, tiles: pass through untouched
  if (same && isAppFile(req, url)) {
    event.respondWith(fetch(req).then((res) => { if (res && res.status === 200) { const c = res.clone(); caches.open(CACHE_NAME).then((ca) => ca.put(req, c)); } return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match('./officer-app.html'))));
    return;
  }
  event.respondWith(caches.match(req).then((cached) => {
    const refresh = fetch(req).then((res) => { if (res && (res.status === 200 || res.type === 'opaque')) { const c = res.clone(); caches.open(CACHE_NAME).then((ca) => ca.put(req, c)); } return res; }).catch(() => cached);
    return cached || refresh;
  }));
});
