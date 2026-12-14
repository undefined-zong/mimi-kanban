// 离线缓存：同站的文件（页面、board.json、图标、manifest）都先上网取最新的，取不到才用缓存；
// 字体缓存一次后离线也能用。这样每次发新版，打开就是新版。
const V = 'mimi-kanban-v5';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/v2-180.png', 'icons/v2-192.png', 'icons/v2-512.png', 'board.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
  if (fonts) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { caches.open(V).then((c) => c.put(req, r.clone())); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // 同站：先网络（跳过浏览器缓存），失败用缓存
  const key = req.mode === 'navigate' ? 'index.html' : url.pathname.endsWith('/board.json') ? 'board.json' : req;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(V).then((c) => c.put(key, copy)); }
    return r;
  }).catch(() => caches.match(key, { ignoreSearch: true })));
});
