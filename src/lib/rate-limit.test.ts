import { beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp, rateLimit } from "./rate-limit";

describe("rateLimit", () => {
	beforeEach(() => {
		vi.useRealTimers();
	});

	it("allows up to the limit, then blocks", () => {
		const key = `t-${Math.random()}`;
		for (let i = 0; i < 3; i++) {
			expect(rateLimit(key, 3, 60_000).ok).toBe(true);
		}
		const blocked = rateLimit(key, 3, 60_000);
		expect(blocked.ok).toBe(false);
		expect(blocked.retryAfter).toBeGreaterThan(0);
	});

	it("frees the window after it elapses", () => {
		vi.useFakeTimers();
		const key = `t-${Math.random()}`;
		expect(rateLimit(key, 1, 1_000).ok).toBe(true);
		expect(rateLimit(key, 1, 1_000).ok).toBe(false);
		vi.advanceTimersByTime(1_001);
		expect(rateLimit(key, 1, 1_000).ok).toBe(true);
		vi.useRealTimers();
	});

	it("isolates keys", () => {
		expect(rateLimit(`a-${Math.random()}`, 1, 60_000).ok).toBe(true);
		expect(rateLimit(`b-${Math.random()}`, 1, 60_000).ok).toBe(true);
	});
});

describe("clientIp", () => {
	it("takes the first x-forwarded-for entry", () => {
		const req = new Request("http://x", {
			headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
		});
		expect(clientIp(req)).toBe("1.2.3.4");
	});

	it("falls back to unknown", () => {
		expect(clientIp(new Request("http://x"))).toBe("unknown");
	});
});
