// Port Nimbus offline helper. The game is one page, so it keeps a copy of that page (and its fonts and
// sign-in code) and serves the copy when there is no internet. Online, it always asks for the newest page first.
const CACHE = 'nimbus-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
// Files from other sites that are safe to keep: fonts and the Firebase code. Never the sign-in or save requests.
const KEEP = [/^https:\/\/fonts\.googleapis\.com\//, /^https:\/\/fonts\.gstatic\.com\//, /^https:\/\/www\.gstatic\.com\/firebasejs\//];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('nimbus-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The game page: newest copy when online, saved copy when offline.
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('/index.html'))) {
    ev.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./', {ignoreSearch: true}).then(r => r || caches.match(req))));
    return;
  }

  // Icons and the manifest from this site, and fonts and Firebase code: saved copy first, refreshed in the background.
  const own = url.origin === location.origin && SHELL.some(p => p !== './' && url.pathname.endsWith('/' + p));
  if (own || KEEP.some(re => re.test(req.url))) {
    ev.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
      return hit ? (net.catch(() => {}), hit) : net;
    })));
  }
});
