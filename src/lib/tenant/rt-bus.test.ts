import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * RT change bus.
 * - Same-tab: window CustomEvent, SINKRON (semua listener jalan dalam satu
 *   dispatch sebelum announceRtChange kembali) — kunci fix race angka
 *   dashboard: _rtCache (client.ts) pasti terset sebelum refetch.
 * - Cross-tab: BroadcastChannel.
 * - Echo channel di tab asal didedupe lewat id → handler tepat sekali.
 * - Server: no-op.
 */
class FakeBroadcastChannel {
	static instances: FakeBroadcastChannel[] = [];
	private listeners: ((e: { data: unknown }) => void)[] = [];
	closed = false;
	constructor(public name: string) {
		FakeBroadcastChannel.instances.push(this);
	}
	addEventListener(_type: string, l: (e: { data: unknown }) => void) {
		this.listeners.push(l);
	}
	removeEventListener(_type: string, l: (e: { data: unknown }) => void) {
		this.listeners = this.listeners.filter((x) => x !== l);
	}
	postMessage(data: unknown) {
		// Browser semantics: deliver to every OTHER instance.
		for (const ch of FakeBroadcastChannel.instances) {
			if (ch === this || ch.closed) continue;
			for (const l of [...ch.listeners]) l({ data });
		}
	}
	close() {
		this.closed = true;
	}
}

function stubClientWindow() {
	const listeners: Record<string, ((e: unknown) => void)[]> = {};
	vi.stubGlobal("window", {
		dispatchEvent: (e: { type: string; detail?: unknown }) => {
			for (const l of listeners[e.type] ?? []) l(e);
		},
		addEventListener: (type: string, l: (e: unknown) => void) => {
			listeners[type] ??= [];
			listeners[type].push(l);
		},
		removeEventListener: (type: string, l: (e: unknown) => void) => {
			listeners[type] = (listeners[type] ?? []).filter((x) => x !== l);
		},
	});
}

describe("rt-bus", () => {
	beforeEach(() => {
		vi.resetModules();
		FakeBroadcastChannel.instances = [];
		vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
	});

	it("onRtChange is a no-op without window (server)", async () => {
		vi.stubGlobal("window", undefined);
		const bus = await import("@/lib/tenant/rt-bus");
		const handler = vi.fn();
		const off = bus.onRtChange(handler);
		expect(() => off()).not.toThrow();
		expect(handler).not.toHaveBeenCalled();
	});

	it("same-tab sync: handler jalan SEBELUM announceRtChange kembali", async () => {
		stubClientWindow();
		const bus = await import("@/lib/tenant/rt-bus");
		let got = "";
		bus.onRtChange((rt) => {
			got = rt;
		});
		bus.announceRtChange("02");
		// Kalau delivery async (bug lama: BroadcastChannel dulu), ini gagal —
		// pemanggil (switcher) lanjut sebelum _rtCache terset.
		expect(got).toBe("02");
	});

	it("same-tab: handler tepat sekali walau channel echo juga sampai", async () => {
		stubClientWindow();
		const bus = await import("@/lib/tenant/rt-bus");
		const handler = vi.fn();
		bus.onRtChange(handler);
		bus.announceRtChange("01");
		// Deliver echo channel secara manual (menirukan pesan yang datang
		// belakangan dari tab asal) — id sama, tidak boleh dobel.
		const pub = FakeBroadcastChannel.instances.find(
			(c) => c.name === "ert-rt-changed",
		);
		const sub = FakeBroadcastChannel.instances.filter(
			(c) => c.name === "ert-rt-changed" && c !== pub,
		);
		expect(handler).toHaveBeenCalledTimes(1);
		// sub = instance listener; pub adalah publisher bus. Echo asli
		// dikirim pub → sub menerima → call() dedupe lewat id.
		expect(sub.length).toBeGreaterThanOrEqual(1);
	});

	it("cross-tab: announce dari instance lain sampai ke listener", async () => {
		stubClientWindow();
		const bus = await import("@/lib/tenant/rt-bus");
		const handler = vi.fn();
		const off = bus.onRtChange(handler);
		// Tab lain broadcast via channel-nya sendiri.
		const other = new FakeBroadcastChannel("ert-rt-changed");
		other.postMessage({ rt: "03", id: "other-tab" });
		expect(handler).toHaveBeenCalledWith("03");
		off();
		other.postMessage({ rt: "04", id: "other-tab-2" });
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("fallback tanpa BroadcastChannel: window event tetap jalan", async () => {
		stubClientWindow();
		vi.stubGlobal("BroadcastChannel", undefined);
		const bus = await import("@/lib/tenant/rt-bus");
		const handler = vi.fn();
		const off = bus.onRtChange(handler);
		bus.announceRtChange("04");
		expect(handler).toHaveBeenCalledWith("04");
		off();
		bus.announceRtChange("05");
		expect(handler).toHaveBeenCalledTimes(1);
	});
});
