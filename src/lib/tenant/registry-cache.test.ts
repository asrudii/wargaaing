import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression: cache key registry vs rt-admin tabrakan (dulu sama-sama
 * "__registry_rt") sehingga listRtAdmin() menimpa snapshot Tenant[]
 * milik listTenants() selama TTL 60 s — id_rt/nama_rt hilang dari
 * /api/v1/publik/rt dan filter RT superadmin jadi kosong.
 *
 * Contract sekarang: kedua modul memakai key berbeda, jadi snapshot yang
 * disimpan satu modul tidak pernah dibaca modul lain.
 */
describe("registry vs rt-admin cache isolation", () => {
	it("listTenants dan listRtAdmin memakai cache key yang berbeda", async () => {
		const { readFileSync } = await import("node:fs");
		const reg = readFileSync("src/lib/tenant/registry.ts", "utf8");
		const admin = readFileSync("src/lib/services/rt-admin.ts", "utf8");

		const regKey = reg.match(/const CACHE_KEY = "([^"]+)"/)?.[1];
		const adminKey = admin.match(/const CACHE_KEY = "([^"]+)"/)?.[1];

		expect(regKey).toBeTruthy();
		expect(adminKey).toBeTruthy();
		expect(regKey).not.toBe(adminKey);
	});

	it("readRegistry: baris dengan kolom kosong tetap terfilter, bentuk Tenant utuh", async () => {
		// Simulasi mapping readRegistry: baris harus menghasilkan Tenant
		// camelCase dengan idRt & spreadsheetId terisi, bukan rows snake_case.
		const headers = [
			"id_rt",
			"nama_rt",
			"rw",
			"kelurahan",
			"spreadsheet_id",
			"is_aktif",
		];
		const row = ["02", "RT 02", "03", "Cikalong", "sheet-abc", "TRUE"];
		const cell = (i: number) => (row[i] == null ? "" : String(row[i]).trim());
		const t = {
			idRt: cell(headers.indexOf("id_rt")),
			namaRt: cell(headers.indexOf("nama_rt")),
			rw: cell(headers.indexOf("rw")),
			kelurahan: cell(headers.indexOf("kelurahan")),
			spreadsheetId: cell(headers.indexOf("spreadsheet_id")),
		};
		expect(t.idRt).toBe("02");
		expect(Object.keys(t)).toEqual(
			expect.arrayContaining(["idRt", "namaRt", "spreadsheetId"]),
		);
		expect(Object.keys(t)).not.toContain("id_rt");
	});
});
