import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Uji cache dua lapis. Yang dijaga di sini bukan "cache-nya kena", tapi hal
 * yang dulu jadi sumber bug: baca-setelah-tulis menyajikan nilai basi, dan
 * kegagalan di lapis 2 menjalar jadi galat ke pengguna.
 *
 * Tenant di-mock jadi satu RT tetap; yang diuji murni perilaku cache.
 */

vi.mock("@/lib/tenant/active", () => ({
	activeCacheKey: async (key: string) => `rt05:${key}`,
}));

/** Panggilan `unstable_cache`/`revalidateTag` yang tercatat selama satu tes. */
type Jejak = {
	bungkus: { keyParts: string[]; tags: string[] }[];
	batal: string[];
};

let jejak: Jejak = { bungkus: [], batal: [] };

/**
 * Tiruan `next/cache` yang berperilaku seperti Data Cache yang SELALU meleset:
 * loader tetap dijalankan. Yang diverifikasi di sini adalah bagaimana modul
 * memakai API-nya (keyParts, tag, kapan dilewati) — bukan mengulang tes Next.
 */
vi.mock("next/cache", () => ({
	unstable_cache: (
		fn: () => Promise<unknown>,
		keyParts: string[],
		opts: { tags?: string[] },
	) => {
		jejak.bungkus.push({ keyParts, tags: opts?.tags ?? [] });
		return fn;
	},
	// Signature Next 16: profil masa berlaku wajib. Yang dicatat cuma tagnya.
	revalidateTag: (tag: string, _profil: unknown) => {
		jejak.batal.push(tag);
	},
}));

/**
 * Modul yang BENAR-BENAR baru tiap tes. Bukan `invalidate()` di `beforeEach`:
 * versi tanpa argumen sengaja menandai semua kunci kotor selama 15 detik
 * (lihat `KOTOR_MS`), jadi memakainya sebagai reset justru mematikan lapis 2
 * di tes berikutnya — keadaan yang tak pernah terjadi di produksi.
 */
async function modul() {
	vi.resetModules();
	return await import("@/lib/cache");
}

beforeEach(() => {
	jejak = { bungkus: [], batal: [] };
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("perilaku dasar — tidak berubah dari versi lama", () => {
	it("loader hanya jalan sekali selama belum basi", async () => {
		const { cached } = await modul();
		const loader = vi.fn(async () => "nilai");
		expect(await cached("warga", loader)).toBe("nilai");
		expect(await cached("warga", loader)).toBe("nilai");
		expect(loader).toHaveBeenCalledTimes(1);
	});

	it("invalidate memaksa pembacaan berikutnya segar", async () => {
		const { cached, invalidate } = await modul();
		await cached("warga", async () => "lama");
		invalidate("warga");

		const loader2 = vi.fn(async () => "baru");
		expect(await cached("warga", loader2)).toBe("baru");
		expect(loader2).toHaveBeenCalledTimes(1);
	});

	it("invalidate satu kunci tidak menjatuhkan kunci lain", async () => {
		const { cached, invalidate } = await modul();
		await cached("warga", async () => "w");
		await cached("keluarga", async () => "k");
		invalidate("warga");

		const kk = vi.fn(async () => "k2");
		expect(await cached("keluarga", kk)).toBe("k");
		expect(kk).not.toHaveBeenCalled();
	});

	// Galat Sheets HARUS terlihat. Cache tidak boleh menelannya jadi data kosong
	// — itu justru kelas bug yang dulu bikin "daftar tampil kosong".
	it("galat dari loader tetap naik, tidak ditelan", async () => {
		const { cached } = await modul();
		await expect(
			cached("warga", async () => {
				throw new Error("kuota Sheets habis");
			}),
		).rejects.toThrow("kuota Sheets habis");
	});
});

describe("lapis 2 — Data Cache Next.js", () => {
	it("kunci memuat prefix RT, tag memakai kunci logis", async () => {
		const { cached } = await modul();
		await cached("warga", async () => "w");

		expect(jejak.bungkus).toHaveLength(1);
		// keyParts ber-RT: RT lain tak boleh berbagi entri yang sama.
		expect(jejak.bungkus[0].keyParts).toEqual(["rt05:warga"]);
		// Tag TANPA prefix RT: satu revalidateTag menjatuhkan semua RT sekaligus,
		// menyamai perilaku invalidate di lapis 1.
		expect(jejak.bungkus[0].tags).toEqual(["warga"]);
	});

	it("invalidate membatalkan tag di lapis 2", async () => {
		const { cached, invalidate } = await modul();
		await cached("warga", async () => "w");
		invalidate("warga");
		await Promise.resolve();
		await Promise.resolve();

		expect(jejak.batal).toContain("warga");
	});

	/**
	 * Regresi yang paling mahal: `invalidate` sinkron sedangkan pembatalan di
	 * lapis 2 menyebar asinkron. Tanpa penanda kotor, pembacaan tepat sesudahnya
	 * masih lewat lapis 2 dan bisa menarik nilai yang BARU SAJA dibuang —
	 * persis kelas bug "sudah disimpan tapi layarnya masih angka lama".
	 */
	it("baca setelah invalidate MELEWATI lapis 2 sepenuhnya", async () => {
		const { cached, invalidate } = await modul();
		await cached("warga", async () => "awal");
		const sebelum = jejak.bungkus.length;

		invalidate("warga");
		const loader = vi.fn(async () => "nilai baru dari sheets");
		expect(await cached("warga", loader)).toBe("nilai baru dari sheets");

		// Tidak ada pembungkusan BARU: loader dipanggil langsung, bukan lewat
		// Data Cache.
		expect(jejak.bungkus.length).toBe(sebelum);
		expect(loader).toHaveBeenCalledTimes(1);
	});

	it("kunci LAIN tetap lewat lapis 2 setelah invalidate", async () => {
		const { cached, invalidate } = await modul();
		// Satu pembacaan dulu supaya modul `next/cache` sudah termuat sebelum
		// yang diukur — `invalidate` memuatnya lewat jalur asinkron, dan
		// mendahuluinya membuat tes mengukur balapan impor, bukan perilaku cache.
		await cached("kas", async () => "x");
		jejak.bungkus = [];

		invalidate("warga");

		await cached("keluarga", async () => "k");
		expect(jejak.bungkus.map((b) => b.tags[0])).toContain("keluarga");
	});
});
