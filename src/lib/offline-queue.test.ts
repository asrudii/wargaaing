import { beforeEach, describe, expect, it, vi } from "vitest";

// jsdom-free minimal localStorage + navigator/fetch mocks.
const store = new Map<string, string>();
beforeEach(() => {
	store.clear();
	vi.resetModules();
	vi.stubGlobal("localStorage", {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => store.set(k, v),
		removeItem: (k: string) => store.delete(k),
	});
	vi.stubGlobal("navigator", { onLine: true });
});

function isi(): Array<{ endpoint: string; rt: string; label: string }> {
	return JSON.parse(store.get("erte:offline-queue:v1") as string);
}

/**
 * Pagar untuk bug 17 Okt — "KK bisa masuk ke RT yang salah".
 *
 * Dulu yang diantre hanya `endpoint` POLOS, padahal URL yang benar sudah
 * dihitung saat submit (`withRt(endpoint, activeRt)`) dan hasilnya cuma dipakai
 * untuk percobaan pertama. Saat flush, `?rt=` sudah hilang dan server memilih
 * tenant dari SESI YANG SEDANG LOGIN → KK milik RT 01 tertulis di RT 02.
 *
 * Sekarang tenant di-pin DI DALAM antrean (`enqueueSubmit` menerima `rt`
 * wajib), jadi pemanggil tidak bisa lupa.
 */
describe("offline-queue — tenant dikunci saat mengantre", () => {
	it("menambahkan ?rt= ke endpoint yang diantre (bukan endpoint polos)", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({
			endpoint: "/api/v1/keluarga",
			rt: "01",
			payload: { a: 1 },
			label: "KK 1",
		});
		expect(isi()[0].endpoint).toBe("/api/v1/keluarga?rt=01");
		expect(isi()[0].rt).toBe("01");
	});

	it("menghormati endpoint yang sudah punya query string", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({
			endpoint: "/api/v1/keluarga?x=1",
			rt: "02",
			payload: {},
			label: "KK 2",
		});
		expect(isi()[0].endpoint).toBe("/api/v1/keluarga?x=1&rt=02");
	});

	it("rt kosong (jalur publik) tidak menambah parameter apa pun", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({ endpoint: "/x", rt: "", payload: {}, label: "KK 3" });
		expect(isi()[0].endpoint).toBe("/x");
	});

	it("mengantre dan menghitung", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({
			endpoint: "/x",
			rt: "",
			payload: { a: 1 },
			label: "KK 1",
		});
		q.enqueueSubmit({
			endpoint: "/x",
			rt: "",
			payload: { a: 2 },
			label: "KK 2",
		});
		expect(q.queueCount()).toBe(2);
	});
});

describe("offline-queue — flush", () => {
	it("sukses: terkirim dan antrean dikosongkan", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({
			endpoint: "/x",
			rt: "01",
			payload: { a: 1 },
			label: "KK 1",
		});
		globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
		const hasil = await q.flushQueue();
		expect(hasil.terkirim).toEqual(["KK 1"]);
		expect(hasil.ditolak).toEqual([]);
		expect(q.queueCount()).toBe(0);
	});

	it("401/403 = bukan pemilik tenant → item DITAHAN, bukan dibuang", async () => {
		// Sesi yang sedang login bukan pemilik RT di URL antrean. Kalau item ini
		// dibuang (perilaku lama), KK-nya hilang tanpa jejak.
		for (const status of [401, 403]) {
			store.clear();
			vi.resetModules();
			const q = await import("./offline-queue");
			q.enqueueSubmit({ endpoint: "/x", rt: "01", payload: {}, label: "KK 1" });
			globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status });
			const hasil = await q.flushQueue();
			expect(hasil.terkirim).toEqual([]);
			expect(hasil.ditolak).toEqual([]);
			expect(q.queueCount()).toBe(1); // tetap menunggu pemiliknya kembali
		}
	});

	it("422 = data tidak sah → dibuang TAPI dilaporkan", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({ endpoint: "/x", rt: "01", payload: {}, label: "KK 1" });
		globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 422 });
		const hasil = await q.flushQueue();
		expect(hasil.terkirim).toEqual([]);
		expect(hasil.ditolak).toEqual(["KK 1"]); // dulu hilang tanpa pesan
		expect(q.queueCount()).toBe(0);
	});

	it("5xx / network mati → ditahan untuk percobaan berikutnya", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({ endpoint: "/x", rt: "01", payload: {}, label: "KK 1" });
		globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
		expect((await q.flushQueue()).terkirim).toEqual([]);
		expect(q.queueCount()).toBe(1);

		globalThis.fetch = vi.fn().mockRejectedValue(new Error("offline"));
		expect((await q.flushQueue()).terkirim).toEqual([]);
		expect(q.queueCount()).toBe(1);
	});

	it("offline: tidak memanggil fetch sama sekali", async () => {
		const q = await import("./offline-queue");
		q.enqueueSubmit({ endpoint: "/x", rt: "", payload: {}, label: "KK 1" });
		vi.stubGlobal("navigator", { onLine: false });
		const fetchSpy = vi.fn();
		globalThis.fetch = fetchSpy;
		const hasil = await q.flushQueue();
		expect(hasil).toEqual({ terkirim: [], ditolak: [] });
		expect(fetchSpy).not.toHaveBeenCalled();
		expect(q.queueCount()).toBe(1);
	});
});
