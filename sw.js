const name = "lyrabay-455c12ceae0b";
const staticResources = ["app.css","app.js","icon-192.png","icon-512.png","index.html","licenses.txt","logo.png","manifest.webmanifest","manrope.woff2"].map((resource) => new URL(resource, self.registration.scope).href);
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(staticResources)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith("lyrabay-") && key !== name).map((key) => caches.delete(key)),
        ),
      ),
  );
});
// Only immutable app assets are candidates. Never store API responses, streams or logins.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url =
    event.request.url === self.registration.scope
      ? new URL("index.html", self.registration.scope).href
      : event.request.url;
  if (!staticResources.includes(url)) return;
  event.respondWith(
    caches.open(name).then(async (cache) => (await cache.match(url)) || fetch(event.request)),
  );
});
