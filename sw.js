// 離線快取策略：
//  - 網頁本身：有網路先抓最新版（跳過 HTTP 快取），沒網路才用快取 → 發布後重開一次就是新版
//  - 圖示、字型：先用快取、背景更新
//  - 地點照片（googleusercontent）：先用快取，出國沒網路也看得到
//  - 同步接口（script.google.com，POST）不經過這裡
const CACHE = "travel-202612091343", IMG = "travel-img";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(SHELL.map(u => fetch(new Request(u, {cache: "reload"})).then(r => r.ok && c.put(u, r)).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname.endsWith("googleusercontent.com") && e.request.destination === "image") {
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r && (r.ok || r.type === "opaque")) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !isFont) return;
  const isPage = e.request.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (isPage) {
    e.respondWith(caches.open(CACHE).then(async c => {
      try {
        const r = await fetch(e.request.url, {cache: "no-store"});
        if (r.ok) { c.put("./", r.clone()); return r; }
        throw new Error(String(r.status));
      } catch (err) {
        return (await c.match("./")) || (await c.match("index.html")) || Response.error();
      }
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, {ignoreSearch: url.origin === location.origin});
    const net = fetch(e.request).then(r => { if (r && (r.ok || r.type === "opaque")) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
