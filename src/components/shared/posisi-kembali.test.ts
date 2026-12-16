import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Permintaan Udi (13 Sep 2026): "semua tombol Kembali harus ada di atas bukan
 * dibawah".
 *
 * Ini penjaga POSISI, bukan bentuk — dan posisi tak bisa diuji dari markup satu
 * komponen, karena `TombolKembali` tidak tahu di mana ia diletakkan. Yang diuji
 * di sini: di setiap berkas yang memakainya, `<TombolKembali` muncul SEBELUM
 * judul halaman (`<h1`) dan sebelum tombol aksi lain.
 *
 * Kenapa berkas sumber, bukan render halaman: halaman-halaman ini
 * server component yang butuh sesi Sheets; menjalankannya di unit test berarti
 * memalsukan seluruh lapisan auth. Membaca urutan baris menangkap regresi
 * sebenarnya (seseorang menempelkan kembali tombol di bawah) dengan biaya nol.
 */

/**
 * Halaman yang WAJIB punya tombol Kembali DI ATAS kontennya.
 *
 * `/profil` DIKELUARKAN 2026-10-21: Udi minta tombol "Kembali ke Dashboard"
 * dihapus dari halaman itu ("tombol back to dashboard nya ilangin aja"),
 * karena sidebar dan bottom-nav sudah memuat jalan pulang. Memasukkannya di
 * sini akan memaksa tombol yang sengaja dihapus untuk kembali.
 */
const BERKAS = [
	"src/app/(app)/keluarga/baru/page.tsx",
	"src/app/(app)/keluarga/[id]/edit/page.tsx",
	"src/app/(app)/warga/[id]/edit/page.tsx",
	"src/app/(auth)/masuk/page.tsx",
	"src/components/keluarga/keluarga-detail.tsx",
	"src/components/warga/warga-detail.tsx",
	"src/components/shared/public-header.tsx",
	"src/components/surat/cetak-surat.tsx",
] as const;

const baca = (f: string) =>
	readFileSync(new URL(`../../../${f}`, import.meta.url), "utf8");

describe("posisi TombolKembali", () => {
	it.each(BERKAS)("%s: TombolKembali ada di berkas", (f) => {
		expect(baca(f)).toContain("<TombolKembali");
	});

	it.each(BERKAS)("%s: TombolKembali sebelum <h1>", (f) => {
		const s = baca(f);
		const iKembali = s.indexOf("<TombolKembali");
		const iJudul = s.indexOf("<h1");
		// public-header tak punya <h1> literal (judul datang dari prop) — lewati.
		if (iJudul === -1) return;
		expect(
			iKembali,
			`TombolKembali di baris ${s.slice(0, iKembali).split("\n").length}, ` +
				`judul di baris ${s.slice(0, iJudul).split("\n").length}`,
		).toBeLessThan(iJudul);
	});

	it("tak ada lagi tombol Kembali bergaya lama (glyph ← atau Button+ghost)", () => {
		for (const f of BERKAS) {
			const s = baca(f);
			expect(s, `${f} masih memakai glyph →`).not.toMatch(/←\s*(Kembali|)/);
			// `<Link href="...">Kembali` tanpa TombolKembali = gaya lama.
			expect(s, `${f} masih punya tautan Kembali mentah`).not.toMatch(
				/<Link href=[^>]*>\s*Kembali/,
			);
		}
	});

	it("keluarga-detail & warga-detail: tepat SATU TombolKembali, bukan dua", () => {
		// Dulu ada dua: satu di atas (state kosong) dan satu di bawah (render
		// normal). Setelah dipindah, tiap render hanya boleh memunculkan satu.
		for (const f of [
			"src/components/keluarga/keluarga-detail.tsx",
			"src/components/warga/warga-detail.tsx",
		]) {
			const n = baca(f).split("<TombolKembali").length - 1;
			expect(n, `${f} punya ${n} TombolKembali`).toBe(2); // 1 di state kosong, 1 di render
			// Yang di render normal harus di ATAS, sebelum blok judul.
			const s = baca(f);
			const terakhir = s.lastIndexOf("<TombolKembali");
			const iJudul = s.indexOf("<h1");
			expect(terakhir).toBeLessThan(iJudul);
		}
	});
});
