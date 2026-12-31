const CACHE_NAME = "ebook-learn-offline-shell-v349";
const APP_FILES = [
  "./",
  "./index.html",
  "./seller-registration.html",
  "./css/style.css?v=315",
  "./css/seller-onboarding-premium.css?v=10",
  "./js/books.js?v=4",
  "./js/auth.js?v=97",
  "./js/international-payment.js",
  "./js/razorpay-payment.js",
  "./js/app.js?v=296",
  "./js/owner-admin.js",
  "./manifest.webmanifest",
  "./assets/app-icon.svg",
  "./assets/jeet-ya-rishta.svg",
  "./assets/jeet-ya-rishta-assamese.svg",
  "./assets/winning-or-relationship-english.svg",
  "./assets/ebook-marketplace-logo.jpg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        // Cache the essential app shell only. Avatars and international
        // payment instruction images are fetched when those screens are used.
        await Promise.all(APP_FILES.map(async path => {
          try {
            const response = await fetch(path, { cache: "no-cache" });
            if (response.ok) await cache.put(path, response);
          } catch (_) {}
        }));
      })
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
  const isShellAsset = /\.(?:css|js|svg|png|jpe?g|webp|woff2?)$/i.test(path)
    || /\/seller-registration\.html$/i.test(path);

  if (isNavigation || isShellAsset) {
    // Network-first keeps published HTML/CSS/JS current after a release.
    // Cached copies remain available as an offline fallback.
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
          if (isNavigation) await cache.put("./index.html", response.clone());
          else await cache.put(path, response.clone());
        }
        return response;
      } catch (_) {
        const cached = await caches.match(request)
          || await caches.match(isNavigation ? "./index.html" : path, { ignoreSearch: true });
        return cached || Response.error();
      }
    })());
    return;
  }

  // Other same-origin GET requests use network-first with cached fallback.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone())));
      }
      return response;
    } catch (_) {
      return (await caches.match(request)) || Response.error();
    }
  })());
});
