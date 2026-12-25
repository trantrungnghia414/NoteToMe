// Service worker: chỉ cache file của app + SDK Firebase. KHÔNG cache API ngoài (Firestore, Auth, Gemini…).
const CACHE = "ntm-v6";
const SHELL = [
  "./", "index.html", "offline.html", "css/style.css", "css/auth.css", "css/mobile.css",
  "js/main.js", "js/app.js", "js/auth.js", "js/db.js", "js/firebase.js", "js/firebase-config.js",
  "manifest.webmanifest", "icons/favicon-64.png", "icons/icon-192-v2.png", "icons/icon-512-v2.png",
  "icons/icon-maskable-512-v2.png", "icons/apple-touch-icon-v2.png"
];

self.addEventListener("install", e => {
  // Cache từng file riêng: thiếu một file không làm hỏng cả bước cài đặt.
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // SDK Firebase (URL có version cố định) → cache-first
  if (url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // Mọi thứ khác ngoài app (Firestore, Auth, Gemini, font…) → để trình duyệt tự xử lý
  if (url.origin !== location.origin) return;
  // Trang trợ giúp đăng nhập của Firebase (/__/auth/…) → không can thiệp
  if (url.pathname.startsWith("/__/")) return;

  // File của app → ưu tiên mạng (luôn mới), mất mạng thì dùng cache
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(hit =>
    hit || (req.mode === "navigate"
      ? caches.match("index.html").then(h => h || caches.match("offline.html"))
      : Response.error()))));
});
