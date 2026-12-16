// Minimal PWA service worker.
//
// Static hashed assets: cache-first (immutable — new deploys use new hashes,
// so a cached chunk is never stale). App shell opens instantly, survives flaky
// HP connections.
//
// Navigations: network-first, and the HTML is NOT cached. This is deliberate.
// A cached HTML shell embeds hashed chunk URLs; after a redeploy those hashes
// rotate, so a stale cached shell references chunks that 404 → the page never
// hydrates → data queries never fire (looks like "stuck loading, no request").
// Not caching navigation HTML removes that whole class of bug. It also avoids
// storing authenticated per-user HTML in CacheStorage.
//
// Offline fallback is the precached public landing "/" only.
// ponytail: no offline write queue — offline queue lives in the app (offline-queue.ts).
const CACHE = "erte-v2";

self.addEventListener("install", (e) => {
	e.waitUntil(
		(async () => {
			try {
				const c = await caches.open(CACHE);
				await c.add("/");
			} catch {
				// Precache is best-effort; SW still installs.
			}
			await self.skipWaiting();
		})(),
	);
});

self.addEventListener("activate", (e) => {
	e.waitUntil(
		(async () => {
			// Drop every older cache — critically, this purges authenticated HTML
			// that erte-v1 used to store for navigations.
			const keys = await caches.keys();
			await Promise.all(
				keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
			);
			await self.clients.claim();
		})(),
	);
});

self.addEventListener("fetch", (e) => {
	const req = e.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;
	// Never touch API calls — data must be live.
	if (url.pathname.startsWith("/api/")) return;

	// Static assets (Next build output): cache-first.
	if (
		url.pathname.startsWith("/_next/static/") ||
		/\.(png|jpg|jpeg|webp|svg|ico|woff2?)$/.test(url.pathname)
	) {
		e.respondWith(
			caches.open(CACHE).then(async (c) => {
				const hit = await c.match(req);
				if (hit) return hit;
				const res = await fetch(req);
				if (res.ok) c.put(req, res.clone());
				return res;
			}),
		);
		return;
	}

	// Navigations / everything else: network-first, no HTML caching. Fall back
	// to the precached public landing only when the network is unreachable.
	if (req.mode === "navigate") {
		e.respondWith(
			(async () => {
				try {
					return await fetch(req);
				} catch {
					return (await caches.match("/")) ?? Response.error();
				}
			})(),
		);
	}
});
