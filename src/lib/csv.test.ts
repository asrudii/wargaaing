import { describe, expect, it } from "vitest";
import { selCsv } from "@/lib/csv";

/**
 * Regression 2026-10-17: tiga route ekspor membiarkan nilai yang dimulai `=`
 * (dan kawan-kawan) masuk mentah ke CSV — dieksekusi Excel sebagai formula di
 * mesin orang yang mengunduh. `nama_lengkap` diisi warga sendiri; `keterangan`
 * kas sebuah RT ikut ke unduhan RW lewat mode "Semua RT".
 */
describe("selCsv", () => {
	it("nilai biasa dibiarkan apa adanya", () => {
		expect(selCsv("Iuran September")).toBe("Iuran September");
		expect(selCsv("100000")).toBe("100000");
		expect(selCsv("")).toBe("");
	});

	it("koma dan kutip dikutip ganda (RFC 4180)", () => {
		expect(selCsv("Iuran, bulan September")).toBe('"Iuran, bulan September"');
		expect(selCsv('Iuran "khusus"')).toBe('"Iuran ""khusus"""');
	});

	it("newline dikutip", () => {
		expect(selCsv("baris1\nbaris2")).toBe('"baris1\nbaris2"');
	});

	it("awalan karakter formula dinetralkan", () => {
		const celaka = '=HYPERLINK("http://jahat","klik")';
		// Dinertralkan DULU (`\'`), baru dikutip karena mengandung kutip.
		expect(selCsv(celaka)).toContain("'=HYPERLINK");
		// Yang dijaga: tak ada sel yang DIBUKA karakter formula. `\t` dan `\r`
		// membuat selnya ikut terkutip (RFC 4180), jadi `\'` duduk setelah
		// kutip pembuka — itu sebabnya polanya `"?` lebih dulu.
		for (const c of ["=", "+", "-", "@", "\t", "\r"]) {
			expect(selCsv(`${c}cmd`)).not.toMatch(/^"?[=+\-@\t\r]/);
		}
	});
});
