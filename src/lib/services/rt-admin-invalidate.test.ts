import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Kontrak: menulis registry RT harus membuang cache DAFTAR TENANT juga.
 *
 * Registry punya dua cache dengan key berbeda (sengaja — lihat
 * registry-cache.test.ts): `__registry_tenants` milik listTenants() (bentuk
 * Tenant camelCase; dipakai dropdown RT, /tenant/selected, /publik/rt) dan key
 * rt-admin (rows snake_case). tambahRt()/editRt() dulu hanya membuang key
 * rt-admin, jadi dropdown RT tetap menyajikan snapshot 60 detik yang belum
 * memuat RT baru — RT-nya terdaftar tapi tidak bisa dipilih (laporan 12 Sep).
 */

const dibuang: string[] = [];
const barisDitulis: Array<{ tab: string; patch: Record<string, string> }> = [];
let barisAwal: Array<Record<string, string>> = [];

vi.mock("@/lib/cache", () => ({
	cached: vi.fn(async (_key: string, loader: () => Promise<unknown>) =>
		loader(),
	),
	invalidate: vi.fn((key?: string) => {
		dibuang.push(key ?? "*");
	}),
}));

vi.mock("@/lib/config", async () => {
	const asli =
		await vi.importActual<typeof import("@/lib/config")>("@/lib/config");
	return {
		...asli,
		env: { ...asli.env, spreadsheetId: () => "SHEET-TEST" },
		registrySpreadsheetId: () => "REG-TEST",
	};
});

vi.mock("@/lib/sheets/repo", () => ({
	getAll: async () => barisAwal,
	append: vi.fn(async () => undefined),
	updateRows: vi.fn(
		async (tab: string, rows: Array<{ patch: Record<string, string> }>) => {
			for (const r of rows) barisDitulis.push({ tab, patch: r.patch });
		},
	),
}));

vi.mock("@/lib/sheets/client", () => ({
	sheetsClient: () => ({
		spreadsheets: {
			get: async () => ({
				data: { sheets: [{ properties: { title: "warga", sheetId: 1 } }] },
			}),
			values: {
				get: async () => ({ data: { values: [] } }),
				batchGet: async () => ({ data: { valueRanges: [] } }),
			},
			batchUpdate: async () => ({ data: {} }),
		},
	}),
}));

const { invalidateTenants } = await import("@/lib/tenant/registry");
const { tambahRt, editRt } = await import("@/lib/services/rt-admin");

beforeEach(() => {
	dibuang.length = 0;
	barisDitulis.length = 0;
	barisAwal = [];
});

describe("tulis registry membuang cache daftar tenant", () => {
	it("invalidateTenants membuang key milik listTenants", async () => {
		const { readFileSync } = await import("node:fs");
		const reg = readFileSync("src/lib/tenant/registry.ts", "utf8");
		const key = reg.match(/const CACHE_KEY = "([^"]+)"/)?.[1];

		invalidateTenants();
		expect(key).toBeTruthy();
		expect(dibuang).toContain(key);
	});

	it("tambahRt membuang cache listTenants, bukan hanya cache rt-admin", async () => {
		barisAwal = [];
		await tambahRt({
			id_rt: "03",
			nama_rt: "RT 03",
			rw: "05",
			kelurahan: "Cikalong",
			spreadsheet_id: "SHEET-03",
		});

		// Dua cache terpisah harus dua-duanya dibuang.
		expect(dibuang.length).toBeGreaterThanOrEqual(2);
		const unik = new Set(dibuang.filter(Boolean));
		expect(unik.size).toBeGreaterThanOrEqual(2);
	});

	it("editRt membuang cache listTenants juga", async () => {
		await editRt("01", { nama_rt: "RT 01 Baru" });

		expect(dibuang.length).toBeGreaterThanOrEqual(2);
		expect(new Set(dibuang.filter(Boolean)).size).toBeGreaterThanOrEqual(2);
		expect(barisDitulis.some((r) => r.tab === "rt")).toBe(true);
	});
});
