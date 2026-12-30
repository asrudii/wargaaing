import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * /donasi-warga adalah DUA halaman dalam satu berkas:
 *
 *  - WARGA     → lihat + nyatakan donasi (`DonasiWargaDirectory`)
 *  - PENGURUS RW → KELOLA (`DonasiDirectory`: tombol "Buka donasi", "Ubah",
 *                  "Kelola donasi masuk")
 *
 * Riwayat: 4 Okt 2026 Udi membuka /donasi-warga sebagai ketua RW dan mendapat
 * tampilan warga biasa — tanpa jalan apa pun untuk mengelola. Sebelumnya
 * halaman ini juga menolaknya mentah-mentah dengan "Akunmu belum terhubung ke
 * RT mana pun", padahal RW memang tak punya `id_rt`.
 *
 * Dua kesalahan itu satu akar: halaman ini menganggap SEMUA pengunjung warga.
 * Tes di bawah mengunci perbaikannya — kalau ada yang mengembalikan RW ke
 * jalur baca-saja, ini merah.
 */
const SUMBER = readFileSync(resolve(__dirname, "page.tsx"), "utf8");

describe("/donasi-warga — RW kelola, warga lihat", () => {
	it("RW mendapat komponen KELOLA, bukan versi warga", () => {
		// Baris pemilih komponen harus punya cabang rw -> DonasiDirectory.
		expect(SUMBER).toMatch(
			/rw\s*\?\s*<DonasiDirectory\s*\/>\s*:\s*<DonasiWargaDirectory/,
		);
	});

	it("masih mengimpor komponen Kelola", () => {
		expect(SUMBER).toContain('from "@/components/donasi/donasi-directory"');
	});

	it("RW TIDAK ditolak pagar idRt", () => {
		// Pagar harus berbentuk `!rw && !session.user.idRt`.
		expect(SUMBER).toMatch(/if\s*\(\s*!rw\s*&&\s*!session\.user\.idRt\s*\)/);
		// Dan bukan pagar lama yang menolak semua orang tanpa id_rt.
		expect(SUMBER).not.toMatch(/if\s*\(\s*!session\.user\.idRt\s*\)/);
	});

	it("warga tetap dapat jalur lihat-saja", () => {
		expect(SUMBER).toContain("<DonasiWargaDirectory />");
		// Warga tetap butuh `id_rt`: donasi RT privat per RT.
		expect(SUMBER).toMatch(/!rw\s*&&\s*!session\.user\.idRt/);
	});

	it("tombol riwayat 'Donasi Saya' hanya untuk warga", () => {
		// Riwayat donasi sendiri itu urusan WARGA, bukan pengurus (keputusan
		// Udi 2026-09-30). RW di halaman ini sedang mengelola.
		expect(SUMBER).toMatch(/rw\s*\?\s*null\s*:/);
	});
});
