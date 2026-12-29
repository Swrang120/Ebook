const CACHE_NAME = "ebook-learn-offline-shell-v335";
const APP_FILES = [
  "./",
  "./index.html",
  "./seller-registration.html",
  "./css/style.css",
  "./css/seller-onboarding-premium.css",
  "./js/books.js",
  "./js/auth.js",
  "./js/international-payment.js",
  "./js/razorpay-payment.js",
  "./js/app.js",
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
    // Cache-first for an instant response; refresh the cache in the background.
    // Versioned CSS/JS URLs can reuse their pre-cached path without query strings.
    const networkUpdate = fetch(request, {
      cache: isNavigation ? "no-cache" : "no-store"
    }).then(async response => {
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(isNavigation ? request : request, response.clone());
      }
      return response;
    });

    event.waitUntil(networkUpdate.then(() => undefined).catch(() => undefined));
    event.respondWith((async () => {
      const cached = await caches.match(request)
        || await caches.match(isNavigation ? "./index.html" : path, { ignoreSearch: true });
      if (cached) return cached;
      try {
        return await networkUpdate;
      } catch (_) {
        return Response.error();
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
