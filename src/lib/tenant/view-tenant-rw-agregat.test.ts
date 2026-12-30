import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI: `rw` (cakupan wilayah) WAJIB masuk `aggregateFn`, bukan `singleFn`.
 *
 * `singleFn` membaca SATU spreadsheet. Tenant rumah `rw` ber-spreadsheetId
 * KOSONG (cakupan wilayah), jadi `singleFn` melempar AggregateModeError →
 * HTTP 500 di SETIAP route yang memakai `withViewTenant` (surat, warga,
 * keluarga, …). Persis inilah yang dilaporkan pemilik produk: /surat 500
 * sebagai superadmin, dan dashboard 500 berantai.
 *
 * Komentar lama di withViewTenant menjanjikan "`rw` jatuh ke singleFn, dan
 * resolveSessionTenant melempar — fail-closed". Janji itu batal begitu
 * resolveSessionTenant memberi `rw` tenant cakupan wilayah (bukan melempar),
 * dan rebutannya berubah jadi 500 berantai.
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

let sesi: { idRt: string | null; role: string } = { idRt: null, role: "rw" };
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

describe("withViewTenant — rw masuk jalur agregat, bukan single", () => {
	it("rw tanpa id_rt memakai aggregateFn (bukan singleFn yang melempar)", async () => {
		const { withViewTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: null, role: "rw" };
		cookieRt = "_rw";
		const simpan = process.env.NEXT_PUBLIC_RW;
		process.env.NEXT_PUBLIC_RW = "02";

		let dipakai = "";
		try {
			const hasil = await withViewTenant(
				new Request("http://x/api"),
				async () => {
					dipakai = "SINGLE";
					throw new Error(
						"AggregateModeError: singleFn tidak boleh dipakai rw",
					);
				},
				async () => {
					dipakai = "AGREGAT";
					return "ok-agregat";
				},
			);
			expect(dipakai).toBe("AGREGAT");
			expect(hasil).toBe("ok-agregat");
		} finally {
			process.env.NEXT_PUBLIC_RW = simpan;
		}
	});

	it("superadmin tetap memakai aggregateFn pada mode agregat", async () => {
		const { withViewTenant } = await import("@/lib/tenant/resolve");
		sesi = { idRt: null, role: "superadmin" };
		cookieRt = "_all";
		let dipakai = "";
		const hasil = await withViewTenant(
			new Request("http://x/api"),
			async () => {
				dipakai = "SINGLE";
				return "ok-single";
			},
			async () => {
				dipakai = "AGREGAT";
				return "ok-agregat";
			},
		);
		expect(dipakai).toBe("AGREGAT");
		expect(hasil).toBe("ok-agregat");
	});
});
