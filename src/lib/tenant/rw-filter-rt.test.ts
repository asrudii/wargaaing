import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI: `rw` harus bisa MEMILIH RT di wilayahnya lewat `?rt=`.
 *
 * Dulu `resolveSessionTenant` menaruh `if (idRt)` SEBELUM apapun, jadi `rw`
 * ber-id_rt=01 selalu mendapat RT 01 — `?rt=02` dibuang diam-diam. Terbukti
 * dari produksi: totalKk identik untuk ?rt=01 / ?rt=02 / ?rt=_rw.
 *
 * Sekarang: slug wilayah (`_rw`/`_all`/kosong) → tenant cakupan wilayah
 * (idRt=`_rw`, spreadsheet kosong); slug RT di wilayah → tenant RT itu;
 * slug RT di LUAR wilayah → lempar (PRD Role RW §7: tak boleh bocor).
 */

const registry = [
	{
		idRt: "01",
		namaRt: "RT 01 Cikalong",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_01",
	},
	{
		idRt: "02",
		namaRt: "RT 02 Cikalong",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_02",
	},
	{
		idRt: "05",
		namaRt: "RT 05 Cikalong",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_05",
	},
];

let sesi: { idRt: string | null; role: string } = { idRt: "01", role: "rw" };
let cookieRt = "";

vi.mock("@/lib/config", () => ({
	env: {
		spreadsheetId: () => "SHEET_ENV",
		superadminEmails: () => [],
		bootstrapEmail: () => "",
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

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: { ...sesi, status: "aktif" } } : null),
}));

vi.mock("next/headers", () => ({
	headers: async () =>
		new Headers(cookieRt ? { cookie: `selected_rt=${cookieRt}` } : {}),
	cookies: async () => ({
		get: () => (cookieRt ? { value: cookieRt } : undefined),
	}),
}));

describe("rw boleh memilih RT di wilayahnya", () => {
	it("?rt=01 → tenant RT 01 (bukan wilayah)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "01";
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("01");
		expect(t.spreadsheetId).toBe("SHEET_01");
	});

	it("?rt=02 → tenant RT 02 — INI yang dulu diabaikan (selalu RT 01)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "02";
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("02");
		expect(t.spreadsheetId).toBe("SHEET_02");
	});

	it("?rt=_rw → cakupan SELURUH wilayah (spreadsheet kosong)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "_rw";
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("_rw");
		expect(t.spreadsheetId).toBe("");
	});

	it("tanpa ?rt → cakupan SELURUH wilayah", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "";
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("_rw");
	});

	it("?rt=05 (RW LAIN) → lempar, tidak bocor (PRD §7)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "05";
		await expect(resolveSessionTenant()).rejects.toThrow(/luar wilayah/i);
	});

	it("ketua (idRt=01, bukan rw) TETAP terkunci ke RT-nya", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: "01", role: "ketua" };
		cookieRt = "02";
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("01");
	});
});
