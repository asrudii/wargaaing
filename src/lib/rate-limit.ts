/**
 * Best-effort in-memory sliding-window rate limiter. No deps, no store.
 *
 * ponytail: state lives in a single warm lambda instance — it resets on cold
 * start and doesn't share across Vercel regions/instances. Good enough to blunt
 * casual spam bursts. Upgrade to Vercel KV / Upstash + a shared window when
 * volumetric or distributed abuse appears.
 */
const hits = new Map<string, number[]>();

export function rateLimit(
	key: string,
	limit: number,
	windowMs: number,
): { ok: boolean; retryAfter: number } {
	const now = Date.now();
	const cutoff = now - windowMs;
	const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);

	if (recent.length >= limit) {
		const retryAfter = Math.ceil((recent[0] + windowMs - now) / 1000);
		hits.set(key, recent);
		return { ok: false, retryAfter };
	}

	recent.push(now);
	hits.set(key, recent);

	// Opportunistic cleanup so the map can't grow unbounded.
	if (hits.size > 5000) {
		for (const [k, ts] of hits) {
			if (ts.every((t) => t <= cutoff)) hits.delete(k);
		}
	}
	return { ok: true, retryAfter: 0 };
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
	const xff = req.headers.get("x-forwarded-for");
	if (xff) return xff.split(",")[0].trim();
	return req.headers.get("x-real-ip")?.trim() || "unknown";
}
