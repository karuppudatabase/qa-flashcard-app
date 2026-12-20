const CACHE_NAME = "qa-board-v2";
const ASSETS = ["/manifest.json"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.url.includes("https://google.com") || e.request.url.includes("googleusercontent.com")) {
    e.respondWith(fetch(e.request));
  } else {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
  }
});
