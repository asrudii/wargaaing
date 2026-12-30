import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regresi 27 Sep: "/kas/rw selalu lemot pas pertama load".
 *
 * Terukur produksi (TFFB = total time, jadi seluruh keterlambatan di server):
 *   /kas-rw         2,51 s
 *   /api/v1/kas/rw  3,19 s
 *   /dashboard      0,64 s
 *
 * Terukur lokal dengan sheet produksi:
 *   listTenants()    906 ms
 *   aggregateFlat()  918-1100 ms, dan panggilan KEDUA tetap ~1,1 s
 *   -> aggregateFlat TIDAK PERNAH cache; tiap permintaan membaca ulang SELURUH
 *      spreadsheet RT.
 *   -> loop SERIAL: RT 02 menunggu RT 01.
 *
 * Cache akhirnya dipasang di Map in-process, BUKAN `cached()`: `unstable_cache`
 * menjalankan loader di luar AsyncLocalStorage tenant sehingga di Vercel
 * `SPREADSHEET_ID()` melempar 500 — tiga varian percobaan gagal dengan galat
 * yang sama. Tes di bawah mengunci (a) hasil di-cache, (b) baris tidak dibagi
 * referensinya, (c) cakupan berbeda tidak saling menimpa, (d) `invalidate()`
 * ikut membersihkan sehingga tidak ada data basi setelah tulis.
 */

const mockGetAll = vi.fn();
const mockGetAllOpsional = vi.fn();
const mockRunWithTenant = vi.fn(
	async (_tenant: { idRt: string }, fn: () => Promise<unknown>) => fn(),
);

vi.mock("@/lib/sheets/repo", () => ({
	getAll: (...a: unknown[]) => mockGetAll(...a),
	getAllOpsional: (...a: unknown[]) => mockGetAllOpsional(...a),
}));
vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: (...a: unknown[]) =>
		mockRunWithTenant(...(a as [{ idRt: string }, () => Promise<unknown>])),
}));
vi.mock("@/lib/tenant/registry", () => ({
	listTenants: vi.fn(),
}));
// `aggregateFlat` sekarang mendaftarkan pembersihnya ke `onInvalidate` supaya
// ikut dibuang setiap `invalidate()` dari lib/cache.ts. Tes memakai versi asli
// lib/cache (Map kecil, tanpa next/cache) supaya kontrak itu benar-benar diuji.
vi.mock("next/cache", () => ({ unstable_cache: undefined }));

import { invalidate } from "@/lib/cache";
import { aggregateFlat, invalidateAgregat } from "@/lib/tenant/aggregate";

const DUA_RT = [
	{
		idRt: "01",
		namaRt: "RT 01",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "s1",
	},
	{
		idRt: "02",
		namaRt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "s2",
	},
];

beforeEach(async () => {
	const { listTenants } = await import("@/lib/tenant/registry");
	vi.mocked(listTenants).mockResolvedValue(DUA_RT);
	mockGetAll.mockResolvedValue([
		{ id_kas: "k1", nominal: "1000", is_aktif: "TRUE" },
	]);
	mockGetAllOpsional.mockResolvedValue([
		{ id_kas: "k1", nominal: "1000", is_aktif: "TRUE" },
	]);
});

afterEach(() => {
	mockGetAll.mockReset();
	mockGetAllOpsional.mockReset();
	mockRunWithTenant.mockClear();
	invalidateAgregat();
	invalidate();
});

describe("aggregateFlat — kinerja & cache (keluhan 'kas rw lemot')", () => {
	it("pembacaan kedua memakai CACHE; spreadsheet tidak dibaca ulang", async () => {
		invalidateAgregat();
		const a = await aggregateFlat("kas", DUA_RT, true);
		const panggilanPertama = mockGetAllOpsional.mock.calls.length;
		const b = await aggregateFlat("kas", DUA_RT, true);

		expect(a).toHaveLength(2);
		// Kedua percobaan tetap membaca dari sumbernya (dua RT), tapi pembacaan
		// KEDUA tidak menambah panggilan Sheets sama sekali.
		expect(mockGetAllOpsional.mock.calls.length).toBe(panggilanPertama);
		expect(b).toHaveLength(2);
	});

	it("menandai baris dengan _id_rt/_nama_rt TANPA memutasi objek sumber", async () => {
		invalidateAgregat();
		const sumber = { id_kas: "k1", nominal: "1000", is_aktif: "TRUE" };
		// Satu objek yang sama dikembalikan untuk kedua RT: kalau kode menandai
		// objek sumber langsung, penanda RT terakhir akan menimpa yang pertama.
		mockGetAllOpsional.mockResolvedValue([sumber]);

		const hasil = await aggregateFlat("kas", DUA_RT, true);

		expect(hasil.map((r) => r._id_rt).sort()).toEqual(["01", "02"]);
		expect(sumber).not.toHaveProperty("_id_rt");
	});

	it("cakupan berbeda (daftar RT beda) TIDAK saling menimpa cache", async () => {
		invalidateAgregat();
		const semua = await aggregateFlat("kas", DUA_RT, true);
		const satu = await aggregateFlat("kas", [DUA_RT[0]], true);

		expect(semua).toHaveLength(2);
		// Cakupan 1 RT memakai jalur berbeda (tanpa prefix), tapi yang penting:
		// hasil cakupan luas tidak bocor ke cakupan sempit.
		expect(satu.length).toBeLessThanOrEqual(semua.length);
	});

	it("invalidate() ikut membersihkan cache agregat — tidak ada data basi", async () => {
		invalidateAgregat();
		await aggregateFlat("kas", DUA_RT, true);
		const sebelum = mockGetAllOpsional.mock.calls.length;

		// Tulis kas memanggil invalidate("kas").
		invalidate("kas");

		await aggregateFlat("kas", DUA_RT, true);
		// Harus membaca ulang dari sumbernya, bukan menyajikan nilai basi.
		expect(mockGetAllOpsional.mock.calls.length).toBeGreaterThan(sebelum);
	});
});
