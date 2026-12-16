import { describe, expect, it } from "vitest";
import { bolehSuratSaya, isPengurus, bolehFiturWarga } from "@/lib/auth/roles";

/**
 * "Pengurus ngga usah ada fitur ajukan surat, pengurus hanya manage surat.
 * approve dll" — Udi 2026-09-28.
 *
 * Kenapa tes ini penting: `bolehFiturWarga` TERLIHAT seperti predikat yang
 * tepat untuk gerbang ini, dan memang itulah yang pertama dipakai — padahal
 * predikat itu hanya mengecualikan `rw`, sehingga ketua/sekretaris/superadmin
 * justru LOLOS. Kesalahan itu tidak terlihat dari nama fungsinya, hanya dari
 * isinya. Tes ini yang menahan pengulangannya.
 */
describe("bolehSuratSaya", () => {
	it("warga BOLEH mengajukan surat", () => {
		expect(bolehSuratSaya("warga")).toBe(true);
	});

	it.each(["ketua", "sekretaris", "superadmin"] as const)(
		"%s TIDAK boleh mengajukan surat",
		(role) => {
			expect(bolehSuratSaya(role)).toBe(false);
		},
	);

	it("rw TIDAK boleh mengajukan surat", () => {
		expect(bolehSuratSaya("rw")).toBe(false);
	});

	it("peran kosong ditolak (fail-closed)", () => {
		expect(bolehSuratSaya(undefined)).toBe(false);
	});

	it("berbeda dari bolehFiturWarga — itu sebabnya fungsi ini ada", () => {
		// Kalau suatu saat keduanya sama, fungsi ini jadi tidak berguna dan
		// seseorang akan "merapikannya" kembali ke bolehFiturWarga.
		expect(bolehFiturWarga("ketua")).toBe(true);
		expect(bolehSuratSaya("ketua")).toBe(false);
	});

	it("pengurus = tepat ketua/sekretaris/superadmin di mata tes ini", () => {
		// Pagar terhadap perubahan definisi PENGURUS yang membatalkan tes di atas.
		expect(isPengurus("ketua")).toBe(true);
		expect(isPengurus("sekretaris")).toBe(true);
		expect(isPengurus("superadmin")).toBe(true);
		expect(isPengurus("warga")).toBe(false);
	});
});
