import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (13 Sep): nomor surat terbit memakai RT yang SALAH.
 *
 * E2E jalur warga menemukan surat warga RT 01 terbit bernomor
 * `001/RT02-RW03/IX/2026`. Penyebabnya `putuskanSurat` memakai kolom `rt` dari
 * BARIS surat/KK — nilai data yang bisa salah isi. Di produksi, 10 dari 12 KK
 * di sheet RT 01 berkolom `rt="02"`, jadi hampir semua surat RT 01 akan
 * bernomor RT 02.
 *
 * Aturan yang dijaga: nomor surat mengikuti RT TENANT yang menerbitkan.
 * Kolom baris hanya dipakai kalau tenant aggregate (tak punya RT tunggal).
 */

const TENANT_RT01 = {
	idRt: "01",
	namaRt: "RT 01",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheetId: "S1",
};

let tenant: typeof TENANT_RT01 | null = TENANT_RT01;

/** Baris surat yang kolom rt-nya SALAH ISI (persis data produksi). */
const BARIS_SURAT = {
	id_surat: "SR01",
	status_surat: "MENUNGGU",
	rt: "02",
	rw: "03",
	keperluan: "test",
};

vi.mock("@/lib/tenant/context", async () => ({
	currentTenantOrNull: () => tenant,
	currentTenant: () => {
		if (!tenant) throw new Error("no tenant");
		return tenant;
	},
}));

vi.mock("@/lib/sheets/repo", () => ({
	findBy: async () => BARIS_SURAT,
	getAll: async () => [BARIS_SURAT],
	updateBy: async () => {},
	appendReturningRow: async () => ({ ...BARIS_SURAT, nomor_surat: "X" }),
}));

vi.mock("@/lib/services/surat-nomor", async (orig) => {
	const actual =
		(await (orig as () => Promise<Record<string, unknown>>)()) ?? {};
	return {
		...actual,
		alokasiNomorUrut: async () => 1,
		newKodeVerifikasi: () => "KODE",
	};
});

const { putuskanSurat } = await import("@/lib/services/surat");

describe("putuskanSurat — nomor surat ikut RT tenant, bukan kolom baris", () => {
	it("tenant RT 01 + baris rt='02' → nomor memuat RT01", async () => {
		tenant = TENANT_RT01;
		const hasil = await putuskanSurat(
			"SR01",
			{ status_surat: "DISETUJUI", catatan_pengurus: "" },
			"x@y.test",
		);
		expect(hasil.nomor_surat).toContain("RT01-RW03");
		expect(hasil.nomor_surat).not.toContain("RT02");
	});

	it("tenant RT 02 → nomor memuat RT02", async () => {
		tenant = { ...TENANT_RT01, idRt: "02" };
		const hasil = await putuskanSurat(
			"SR01",
			{ status_surat: "DISETUJUI", catatan_pengurus: "" },
			"x@y.test",
		);
		expect(hasil.nomor_surat).toContain("RT02-RW03");
	});

	it("tenant aggregate (_all) → jatuh ke kolom baris (tak ada RT tunggal)", async () => {
		tenant = { ...TENANT_RT01, idRt: "_all" };
		const hasil = await putuskanSurat(
			"SR01",
			{ status_surat: "DISETUJUI", catatan_pengurus: "" },
			"x@y.test",
		);
		expect(hasil.nomor_surat).toContain("RT02"); // nilai baris
	});
});
