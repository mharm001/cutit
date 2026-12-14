// Vite injects the contents of this build, including both entry points.
const NAME = "cutit-shell-__REVISION__";
const files = __FILES__;

self.addEventListener("install", (event) => {
  // WebKit can reuse a cached directory page before the worker sees its navigation.
  const pages = files
    .filter((file) => file.endsWith("index.html"))
    .map((file) => file.slice(0, -"index.html".length) || "./");
  event.waitUntil(
    caches
      .open(NAME)
      // A previous release's HTML can still be fresh in the HTTP cache.
      .then((cache) =>
        cache.addAll(
          [...files, ...pages].map(
            (file) => new Request(file, { cache: "reload" }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== NAME &&
                (key === "cutit-v1" || key.startsWith("cutit-shell-")),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  )
    return;
  const path = new URL(request.url);
  if (path.pathname.endsWith("/")) path.pathname += "index.html";
  const file = path.pathname.slice(
    new URL(self.registration.scope).pathname.length,
  );
  if (!files.includes(file)) return;
  event.respondWith(
    caches
      .open(NAME)
      .then(async (cache) => (await cache.match(file)) || fetch(request)),
  );
});
