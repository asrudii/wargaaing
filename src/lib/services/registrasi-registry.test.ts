import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Regression laporan 12 Sep: approve pendaftar → POST/PATCH balas error
 * ("Gagal menyimpan"), padahal setelah refresh datanya sudah masuk.
 *
 * Penyebab: respons PATCH menyusun antrean segar lewat `getAll("users")`
 * TANPA `runWithRegistry`. Tanpa konteks registry, `activeTenant()` memakai
 * cookie `selected_rt` → membaca spreadsheet RT, yang tidak punya tab
 * `users` → Sheets melempar → 500 setelah tulis sukses.
 *
 * Tabel `users` tinggal di spreadsheet REGISTRY. Setiap akses langsung
 * (bukan lewat helper users.ts yang sudah membungkus) wajib dibungkus.
 */
describe("tabel users selalu diakses lewat registry", () => {
	const src = readFileSync("src/lib/services/registrasi.ts", "utf8");

	it('getAll("users") dibungkus runWithRegistry', () => {
		const telanjang = /(^|[^)])getAll\("users"\)/.test(
			src.replace(/runWithRegistry\(\(\) => getAll\("users"\)\)/g, ""),
		);
		expect(telanjang).toBe(false);
		expect(src).toContain('runWithRegistry(() => getAll("users"))');
	});
});
