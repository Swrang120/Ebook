const CACHE_NAME = "ebook-learn-offline-shell-v333";
const APP_FILES = [
  "./", "./index.html",
  "./New Project 1 [79BC62B].png", "./New Project 1 [490F812].png", "./New Project 1 [9688D0D].png",
  "./avatar1.png",
  "./avatar2.png",
  "./avatar3.png",
  "./avatar4.png",
  "./avatar5.png",
  "./avatar6.png",
  "./avatar7.png",
  "./avatar8.png",
  "./avatar9.png",
  "./avatar10.png",
  "./avatar11.png",
  "./avatar12.png", "./css/style.css", "./js/app.js", "./js/books.js",
  "./js/auth.js", "./js/international-payment.js", "./js/razorpay-payment.js", "./js/owner-admin.js", "./manifest.webmanifest", "./assets/app-icon.svg", "./assets/shop-logos.webp", "./assets/shop-logos.svg", "./ebook-marketplace-logo.png", "./assets/ebook-hero-reader.webp", "./assets/ebook-marketplace-logo.jpg", "./assets/ebook-learn-social-preview.svg",
  "./assets/jeet-ya-rishta.svg", 
  "./assets/jeet-ya-rishta-assamese.svg", "./assets/winning-or-relationship-english.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  const isNavigation = request.mode === "navigate";
  const path = url.pathname;
  const isShellAsset = /\.(?:css|js|svg|png|jpe?g|webp|woff2?)$/i.test(path);

  // Keep the app shell instantly available offline. The new cache version is
  // populated during install, so CSS/JS/logo assets are ready before activation.
  if (isShellAsset) {
    event.respondWith((async () => {
      const isCodeAsset = /\\.(?:css|js)$/i.test(path);
      // Always try the latest CSS/JS first. The old ignoreSearch cache lookup
      // could serve stale filter markup even after the HTML query version changed.
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) {
          await (await caches.open(CACHE_NAME)).put(request, response.clone());
          return response;
        }
      } catch (_) {}
      const cached = await caches.match(request) || (isCodeAsset ? await caches.match(path) : await caches.match(request, { ignoreSearch: true }));
      return cached || Response.error();
    })());
    return;
  }

  if (isNavigation) {
    event.respondWith((async () => {
      const cached = await caches.match(request) || await caches.match("./index.html");
      try {
        const network = await Promise.race([
          fetch(request, { cache: "no-cache" }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("navigation-timeout")), 5000))
        ]);
        if (network && network.ok) {
          const copy = network.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, copy)));
        }
        return network;
      } catch (_) {
        return cached || Response.error();
      }
    })());
    return;
  }

  // Other same-origin GET requests use network-first with the cached response
  // as a fallback; cross-origin Supabase/API traffic remains untouched.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone())));
      return response;
    } catch (_) {
      return (await caches.match(request)) || (await caches.match("./index.html")) || Response.error();
    }
  })());
});
