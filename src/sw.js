// Vite injects the contents of this build, including redirects for old bookmarks.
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

async function activate() {
  let retiredCalculator = false;
  for (const key of await caches.keys()) {
    if (key === NAME || !(key === "cutit-v1" || key.startsWith("cutit-shell-")))
      continue;
    const page = await caches.match("index.html", { cacheName: key });
    if (page && (await page.text()).includes('id="root"'))
      retiredCalculator = true;
    await caches.delete(key);
  }
  await self.clients.claim();
  // The retired worker may already have served the old UI for this visit.
  // Only refresh the foreground entry page on this one-time transition.
  if (!retiredCalculator) return;
  const scope = new URL(self.registration.scope);
  for (const tab of await self.clients.matchAll({ type: "window" })) {
    const url = new URL(tab.url);
    if (!tab.focused || !url.href.startsWith(scope.href)) continue;
    const path = url.pathname.slice(scope.pathname.length);
    const file = !path || path.endsWith("/") ? path + "index.html" : path;
    if (!file.endsWith("index.html") || !files.includes(file)) continue;
    // A same-path navigation with a fragment can leave the old document open.
    url.pathname = scope.pathname + (path ? "" : "index.html");
    // Fetching the new document can only finish once activation completes.
    tab.navigate(url.href).catch(() => {});
  }
}

self.addEventListener("activate", (event) => event.waitUntil(activate()));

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
