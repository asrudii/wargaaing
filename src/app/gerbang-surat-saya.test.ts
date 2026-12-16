import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Gerbang `/surat/saya` HARUS ada di layout, bukan di halamannya.
 *
 * Ini pelajaran mahal dari 2026-09-28. Percobaan pertama menaruh
 * `redirect()` di `src/app/(app)/surat/saya/page.tsx`. `npx next build`
 * sukses, `tsc` bersih, tes hijau — tapi `rw` dan pengurus TETAP bisa membuka
 * halaman itu lewat URL langsung, karena halamannya dirender statis saat build
 * tanpa sesi sehingga `redirect()`-nya tidak pernah masuk ke output build.
 * Hanya uji browser berperan nyata yang menangkapnya.
 *
 * Kalau seseorang memindahkan gerbangnya kembali ke halaman (terlihat lebih
 * rapi), tes ini gagal — dan itu memang tujuannya.
 */
const LAYOUT = readFileSync("src/app/(app)/layout.tsx", "utf8");
const HALAMAN = readFileSync("src/app/(app)/surat/saya/page.tsx", "utf8");
const KUNCI = readFileSync(
	"src/components/shell/kunci-surat-saya.tsx",
	"utf8",
);

describe("gerbang /surat/saya ada di layout", () => {
	it("layout merender KunciSuratSaya", () => {
		expect(LAYOUT).toContain("<KunciSuratSaya");
	});

	it("layout memberi tahu predikatnya, bukan menebak dari peran mentah", () => {
		expect(LAYOUT).toContain("bolehSuratSaya(role)");
	});

	it("halamannya TIDAK lagi memakai redirect sendiri", () => {
		// Bukan gaya: gerbang di halaman TERBUKTI tidak masuk ke build.
		const kode = HALAMAN.replace(/\/\*[\s\S]*?\*\//g, "");
		expect(kode).not.toContain("redirect(");
		expect(kode).not.toContain("pengurusEfektif");
	});

	it("komponen kunci memantulkan ke /surat, bukan diam saja", () => {
		expect(KUNCI).toContain('router.replace("/surat")');
		expect(KUNCI).toContain('pathname === "/surat/saya"');
	});
});
