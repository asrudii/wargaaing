import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Uji pengunci fix 8 Sep: baris soft-deleted (is_aktif=FALSE) tidak boleh
 * muncul di daftar gabungan superadmin "Semua RT". Sebelum fix, baris KK
 * yang sudah dihapus tetap tampil di mode aggregate (produksi bug report).
 * Tab tanpa kolom is_aktif (pengaduan lama dsb.) harus lolos apa adanya.
 */

vi.mock("@/lib/sheets/repo", () => ({
	getAll: vi.fn(),
	getAllOpsional: vi.fn(),
}));
// `aggregateFlat` men-cache hasil per-tab (22 Sep) supaya /kas-rw tidak
// membaca ulang seluruh spreadsheet tiap muat. Cache sebenarnya
// (`@/lib/cache`) menarik next-auth → `next/server`, yang tak bisa di-resolve
// di lingkungan vitest. Mock in-memory ini meniru kontraknya dan menyediakan
// `__store` supaya tiap tes mulai dari cache kosong — tanpa itu tes kedua
// membaca hasil tes pertama dan menguji hal yang salah.
vi.mock("@/lib/cache", () => {
	const store = new Map<string, { at: number; value: unknown }>();
	return {
		__store: store,
		// `aggregateFlat` (sejak 27 Sep) mendaftarkan pembersih cache-nya ke
		// `onInvalidate` supaya ikut dibuang setiap `invalidate()`. Mock ini
		// harus menyediakannya, kalau tidak modul gagal dimuat.
		onInvalidate: vi.fn(),
		cached: vi.fn(async (key: string, loader: () => Promise<unknown>) => {
			const hit = store.get(key);
			if (hit) return hit.value;
			const value = await loader();
			store.set(key, { at: Date.now(), value });
			return value;
		}),
		invalidate: vi.fn(() => store.clear()),
	};
});
vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () => [
		{
			idRt: "rt05",
			namaRt: "RT 05",
			rw: "02",
			kelurahan: "C",
			spreadsheetId: "S5",
		},
		{
			idRt: "rt06",
			namaRt: "RT 06",
			rw: "02",
			kelurahan: "C",
			spreadsheetId: "S6",
		},
	],
}));

import { getAll } from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { listTenants } from "@/lib/tenant/registry";

const mockGetAll = vi.mocked(getAll);

afterEach(async () => {
	mockGetAll.mockReset();
	// Cache mock hidup lintas tes — kalau tidak dibersihkan, tes berikutnya
	// membaca hasil tes sebelumnya dan tidak benar-benar menguji apa pun.
	const cache = (await import("@/lib/cache")) as unknown as {
		__store?: Map<string, unknown>;
	};
	cache.__store?.clear();
});

it("keluarga: is_aktif=FALSE dibuang dari gabungan", async () => {
	mockGetAll.mockImplementation(async (tab: string) => {
		if (tab !== "keluarga") return [];
		return [
			{ id_keluarga: "K-1", is_aktif: "TRUE" },
			{ id_keluarga: "K-2", is_aktif: "FALSE" }, // sudah dihapus
			{ id_keluarga: "K-3", is_aktif: "" }, // kolom belum pernah diisi
		];
	});
	const rows = await aggregateFlat("keluarga");
	// 2 RT → tiap baris fixture muncul 2× (perilaku benar untuk agregat)
	expect(rows.map((r) => r.id_keluarga)).toEqual(["K-1", "K-3", "K-1", "K-3"]);
	expect(rows.filter((r) => r.id_keluarga === "K-2")).toHaveLength(0); // soft-deleted tak lolos
	// prefix RT tetap nempel
	expect(rows[0]?._id_rt).toBe("rt05");
	expect(rows[2]?._id_rt).toBe("rt06");
});

it("tab tanpa kolom is_aktif lolos apa adanya", async () => {
	mockGetAll.mockResolvedValue([
		{ id_aduan: "A-1", is_aktif: "" },
		{ id_aduan: "A-2", is_aktif: "" },
	]);
	const rows = await aggregateFlat("pengaduan");
	expect(rows).toHaveLength(4); // 2 RT × 2 baris
});

it("cuma 1 RT: soft-deleted juga dibuang (jalur skip loop)", async () => {
	const registry = await import("@/lib/tenant/registry");
	vi.spyOn(registry, "listTenants").mockResolvedValue([
		{
			idRt: "rt05",
			namaRt: "RT 05",
			rw: "02",
			kelurahan: "C",
			spreadsheetId: "S5",
		},
	]);
	mockGetAll.mockResolvedValue([{ id_keluarga: "K-9", is_aktif: "FALSE" }]);
	const rows = await aggregateFlat("keluarga");
	expect(rows).toHaveLength(0);
});

/**
 * Bug produksi 13 Sep (ketemu lewat probe /kas sebagai superadmin): tab yang
 * lahir dari aplikasi (`kas`) belum ada sebelum pencatatan pertama, dan
 * `getAll` melempar untuk range tak dikenal → mode "Semua RT" balas 500
 * padahal isinya cuma "belum ada transaksi". Tab WAJIB tetap harus berisik.
 */
it("opsional=true: tab belum ada → [] (bukan lempar/500)", async () => {
	const repo = await import("@/lib/sheets/repo");
	const opsional = vi.mocked(repo.getAllOpsional);
	opsional.mockResolvedValue([]);
	mockGetAll.mockRejectedValue(new Error("Unable to parse range: kas!A1"));

	await expect(aggregateFlat("kas")).rejects.toThrow(/Unable to parse range/);
	await expect(aggregateFlat("kas", undefined, true)).resolves.toEqual([]);
	expect(opsional).toHaveBeenCalled();
});
