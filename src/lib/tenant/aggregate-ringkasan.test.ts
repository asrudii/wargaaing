import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Kontrak: `aggregateRingkasan` WAJIB menjalankan `ringkasanFn` di dalam
 * konteks tenant NYATA — termasuk jalur registry berisi 1 RT.
 *
 * Bug produksi (dilaporkan 20 Sep lewat curl /api/v1/dashboard/ringkasan):
 * superadmin di mode "Semua RT" dapat HTTP 500 body kosong. Sebabnya jalur
 * `rt.length <= 1` memanggil `ringkasanFn()` TANPA `runWithTenant`, sehingga
 * tenant aktif tetap `_all` (spreadsheetId "") dari `withSessionTenant` →
 * `listKeluarga()` → `getAll()` → `activeSpreadsheetId()` melempar
 * AggregateModeError → 500.
 *
 * Jalur `aggregateFlat` sudah benar (membungkus `runWithTenant(t, ...)`) dan
 * jadi acuan kontrak ini.
 */
vi.mock("@/lib/tenant/registry", () => ({ listTenants: vi.fn() }));
// repo menarik googleapis yang tidak ada di VPS ini; aggregate hanya butuh tipe
// `Row` + getAll/getAllOpsional, dan keduanya tidak dipanggil di test ini.
vi.mock("@/lib/sheets/repo", () => ({
	getAll: vi.fn(),
	getAllOpsional: vi.fn(),
}));

const { listTenants } = await import("@/lib/tenant/registry");
const { aggregateRingkasan } = await import("@/lib/tenant/aggregate");
const { currentTenantOrNull, runWithTenant } = await import(
	"@/lib/tenant/context"
);

const RT01 = {
	idRt: "01",
	namaRt: "RT 01",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheetId: "SHEET-RT-01",
};
const RT02 = {
	...RT01,
	idRt: "02",
	namaRt: "RT 02",
	spreadsheetId: "SHEET-RT-02",
};

const KOSONG = {
	totalKk: 0,
	totalWarga: 0,
	lakiLaki: 0,
	perempuan: 0,
	usia: { balita: 0, anak: 0, dewasa: 0, lansia: 0 },
	menungguVerifikasi: 0,
	belumDiperbarui: 0,
};

beforeEach(() => {
	vi.mocked(listTenants).mockReset();
});

describe("aggregateRingkasan", () => {
	it("jalur 1 RT: ringkasanFn dapat tenant nyata, bukan mode _all", async () => {
		vi.mocked(listTenants).mockResolvedValue([RT01]);

		let terlihat: { idRt: string; spreadsheetId: string } | null = null;
		const hasil = await aggregateRingkasan(async () => {
			const t = currentTenantOrNull();
			terlihat = t ? { idRt: t.idRt, spreadsheetId: t.spreadsheetId } : null;
			return KOSONG;
		});

		expect(terlihat).toEqual({ idRt: "01", spreadsheetId: "SHEET-RT-01" });
		expect(hasil.perRt).toEqual([
			{ id_rt: "01", nama_rt: "RT 01", data: KOSONG },
		]);
	});

	it("jalur 1 RT: tetap jalan walau pemanggil sudah set tenant _all", async () => {
		vi.mocked(listTenants).mockResolvedValue([RT01]);

		// Meniru withSessionTenant untuk superadmin mode "Semua RT".
		const ALL = {
			idRt: "_all",
			namaRt: "Semua RT",
			rw: "",
			kelurahan: "",
			spreadsheetId: "",
		};
		const hasil = await runWithTenant(ALL, () =>
			aggregateRingkasan(async () => {
				const t = currentTenantOrNull();
				// Tanpa fix, spreadsheetId === "" → di produksi activeSpreadsheetId()
				// melempar AggregateModeError → 500.
				if (!t?.spreadsheetId) throw new Error("AGGREGATE_MODE_ERROR");
				return KOSONG;
			}),
		);

		expect(hasil.totalKk).toBe(0);
		expect(hasil.perRt).toHaveLength(1);
	});

	it("jalur banyak RT: tiap RT dibaca di konteksnya sendiri, lalu dijumlah", async () => {
		vi.mocked(listTenants).mockResolvedValue([RT01, RT02]);

		const dilihat: string[] = [];
		const hasil = await aggregateRingkasan(async () => {
			const t = currentTenantOrNull();
			dilihat.push(t?.idRt ?? "?");
			return { ...KOSONG, totalKk: 2, totalWarga: 5 };
		});

		expect(dilihat).toEqual(["01", "02"]);
		expect(hasil.totalKk).toBe(4);
		expect(hasil.totalWarga).toBe(10);
		expect(hasil.perRt.map((p) => p.id_rt)).toEqual(["01", "02"]);
	});

	it("registry kosong: tidak melempar, perRt kosong", async () => {
		vi.mocked(listTenants).mockResolvedValue([]);
		const hasil = await aggregateRingkasan(async () => KOSONG);
		expect(hasil.totalKk).toBe(0);
	});
});
