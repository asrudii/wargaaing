import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Aturan: daftar akun (`/akun`) TIDAK menawarkan pemilih RT.
 *
 * Permintaan pemilik aplikasi (28 Sep): "superadmin dan pengurus rw ngga usah
 * ada pilihan rt di list akun". Dua peran itu dua-duanya MELIHAT lintas RT,
 * jadi memilih satu RT di daftarnya menyesatkan — dan memang tak ada gunanya:
 *   - `rw`  : wilayahnya seluruh RW, tidak terikat satu RT (PRD Role RW §4).
 *   - superadmin: mengelola aplikasi lintas RT.
 *
 * Kenapa ini berkas test dan bukan sekadar catatan: pemilih RT sebelumnya
 * muncul karena GERBANGNYA CUMA `superadmin` (bukan "peran yang butuh RT"),
 * jadi cukup satu perubahan kecil untuk memunculkannya lagi untuk `rw`.
 *
 * Catatan cakupan: menambah akun ke RT (dan memindahkannya) tetap bisa lewat
 * dialog Tambah Akun, yang sudah memakai `perluRt` untuk menyembunyikan pemilih
 * RT dari peran tanpa RT. Yang dihapus di sini HANYA pemilih di daftar akun.
 */
describe("daftar akun tidak menawarkan pemilih RT", () => {
	const daftar = readFileSync(
		"src/components/settings/users-manager.tsx",
		"utf8",
	);

	it("tidak ada lagi komponen pemilih RT di daftar akun", () => {
		// `RtSelect` adalah komponen yang dirender per-baris untuk memindah akun
		// antar-RT. Kalau ia kembali, pemilih itu ikut kembali.
		expect(daftar).not.toContain("function RtSelect");
		expect(daftar).not.toMatch(/<RtSelect\b/);
	});

	it("tidak ada dropdown RT (Select) di daftar akun", () => {
		// Penanda paling langsung: tidak boleh ada controlled Select yang
		// nilainya `u.idRt` — itu bentuk pemilih RT per-akun.
		expect(daftar).not.toMatch(/value=\{u\.idRt \?\? ""\}/);
		expect(daftar).not.toMatch(/onValueChange=\{\(idRt\)/);
	});

	it("tidak ada tombol/kolom aksi untuk memindahkan akun antar-RT", () => {
		expect(daftar).not.toContain('placeholder="Belum ada RT"');
		expect(daftar).not.toMatch(/aria-label=\{`RT untuk \$\{u\.email\}`\}/);
	});

	it("info RT tetap ditampilkan sebagai teks biasa (bukan hilang)", () => {
		// Menghapus pemilihnya bukan alasan menghapus informasinya: pengurus
		// tetap perlu tahu tiap akun terikat RT mana. Harus berupa teks.
		expect(daftar).toMatch(/idRt/);
		expect(daftar).toMatch(/RT/);
	});
});
