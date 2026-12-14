// 离线缓存：页面和图标先用缓存打开，再在后台更新；board.json 先上网取，取不到用缓存；字体缓存一次后离线也能用。
const V = 'mimi-kanban-v3';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'board.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.github.com') return; // 同步请求不缓存
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;

  if (url.pathname.endsWith('/board.json')) {
    // 先网络后缓存
    e.respondWith(fetch(req).then((r) => { if (r.ok) caches.open(V).then((c) => c.put('board.json', r.clone())); return r; })
      .catch(() => caches.match('board.json')));
    return;
  }
  if (fonts) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { caches.open(V).then((c) => c.put(req, r.clone())); return r; })));
    return;
  }
  // 页面和图标：先缓存，后台更新
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(caches.open(V).then((c) => c.match(key, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});
