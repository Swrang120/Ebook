const CACHE_NAME = "ebook-learn-seller-layer-v286";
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
  const isUpdatableAsset = /\.(?:html|js|css)$/.test(url.pathname);

  // GitHub Pages root URLs end in "/", not ".html". Treat every navigation
  // as network-first so a cached "./" can never pin the old index.html.
  if (isNavigation || isUpdatableAsset) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          return (await caches.match(request)) || (await caches.match("./index.html"));
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match("./index.html")))
  );
});
