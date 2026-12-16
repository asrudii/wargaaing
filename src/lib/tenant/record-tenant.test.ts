import { describe, expect, it, vi } from "vitest";

/**
 * Uji pengunci fix edit-by-id (bug produksi: superadmin edit KK → error).
 *
 * Kontrak yang dikunci: tenant untuk EDIT/DELETE record existing diambil
 * dari _id_rt RECORD (aggregateFlat), BUKAN dari RT terpilih di sesi
 * (cookie selected_rt / RT pemilik akun). Kalau perilaku ini dibalik lagi,
 * tes ini gagal — dan superadmin mode "Semua RT" kembali tidak bisa edit.
 *
 * Registry, auth (sesi), dan aggregateFlat di-mock; yang diuji: pemetaan
 * _id_rt → tenant dan spreadsheet tujuan tulis di dalam runWithTenant.
 */

const registry = [
	{
		idRt: "rt05",
		namaRt: "RT 05",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT05",
	},
	{
		idRt: "rt06",
		namaRt: "RT 06",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT06",
	},
];

vi.mock("@/lib/config", () => ({
	env: {
		spreadsheetId: () => "SHEET_ENV",
		serviceAccountEmail: () => "sa@example.com",
		privateKey: () => "key",
		aiBaseUrl: () => null,
		aiApiKey: () => null,
		aiVisionModel: () => "tabi",
		baseUrl: () => "http://localhost:3000",
	},
}));

vi.mock("@/lib/tenant/registry", async () => {
	const actual = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...actual,
		listTenants: async () => registry,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
	};
});

// Sesi = RT "terpilih" superadmin (dari cookie selected_rt). Default rt06
// untuk membuktikan tulisan TIDAK mengikuti pilihan sesi. `let` disengaja
// (pola sama dengan tenant.test.ts) meski di berkas ini tak direassign.
// biome-ignore lint/style/useConst: sesi sengaja bisa diubah antar-test di masa depan
let sessionIdRt: string | null = "rt06";
vi.mock("@/lib/auth", () => ({
	auth: async () => (sessionIdRt ? { user: { idRt: sessionIdRt } } : null),
}));

// aggregateFlat: tiap baris bawa _id_rt (kontrak yang diandalkan fix).
vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async (tab: string) =>
		tab === "keluarga"
			? [
					{ id_keluarga: "K-05", no_kk: "3201", _id_rt: "rt05" },
					{ id_keluarga: "K-06", no_kk: "3202", _id_rt: "rt06" },
				]
			: [
					{ id_warga: "W-05", id_keluarga: "K-05", _id_rt: "rt05" },
					{ id_warga: "W-06", id_keluarga: "K-06", _id_rt: "rt06" },
				],
}));

const { runWithTenant } = await import("@/lib/tenant/context");
const { activeSpreadsheetId } = await import("@/lib/tenant/active");
const { findRecordAcrossTenants } = await import("@/lib/tenant/record-tenant");

describe("edit/delete by-id: RT dari RECORD, bukan RT terpilih", () => {
	it("edit KK milik RT05 saat sesi terpilih RT06 → tulis ke SHEET_RT05", async () => {
		// Sesi "terpilih" rt06; tanpa fix, withSessionTenant menulis ke RT06
		// tempat K-05 tidak ada → NotFoundError → "an error occurred".
		expect(sessionIdRt).toBe("rt06");
		expect(await activeSpreadsheetId()).toBe("SHEET_RT06"); // jalur lama = salah

		const hit = await findRecordAcrossTenants(
			"keluarga",
			"id_keluarga",
			"K-05",
		);
		if (!hit) throw new Error("K-05 harus ketemu di RT05");
		expect(hit.tenant.idRt).toBe("rt05");

		// Jalur tulis fix: runWithTenant(tenant-dari-record) mendarat di RT05.
		const sheet = await runWithTenant(hit.tenant, () => activeSpreadsheetId());
		expect(sheet).toBe("SHEET_RT05");
	});

	it("edit warga milik RT06 → tenant rt06 meski sesi rt06 berbeda konteks", async () => {
		const hit = await findRecordAcrossTenants("warga", "id_warga", "W-06");
		if (!hit) throw new Error("W-06 harus ketemu di RT06");
		expect(hit.tenant.spreadsheetId).toBe("SHEET_RT06");
		const sheet = await runWithTenant(hit.tenant, () => activeSpreadsheetId());
		expect(sheet).toBe("SHEET_RT06");
	});

	it("record tak dikenal → null (route membalas 404, bukan 500)", async () => {
		const hit = await findRecordAcrossTenants(
			"keluarga",
			"id_keluarga",
			"K-XX",
		);
		expect(hit).toBeNull();
	});

	it("_id_rt kosong pada baris → null (tidak menebak RT pertama)", async () => {
		const mod = await import("@/lib/tenant/aggregate");
		const spy = vi
			.spyOn(mod, "aggregateFlat")
			.mockResolvedValue([{ id_keluarga: "K-07", no_kk: "3203", _id_rt: "" }]);
		const hit = await findRecordAcrossTenants(
			"keluarga",
			"id_keluarga",
			"K-07",
		);
		expect(hit).toBeNull();
		spy.mockRestore();
	});
});
