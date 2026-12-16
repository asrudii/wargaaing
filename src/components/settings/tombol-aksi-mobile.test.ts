import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Aturan: tombol aksi (Hapus/Aktifkan/Nonaktifkan) HARUS tersedia untuk peran
 * yang sama di HP dan di desktop.
 *
 * Kenapa ini berkas test: `users-manager.tsx` merender daftar akun DUA kali —
 * `Kartu` untuk HP (`md:hidden`) dan `Row`/tabel untuk desktop (`hidden md:table`).
 * Keduanya punya gerbang sendiri, dan gerbangnya sempat BEDA:
 *
 *   Kartu : `{superadmin && !lihatSaja ? ...}`   ← Ketua/Sekretaris tak dapat tombol
 *   Row   : `{lihatSaja ? null : ...}`           ← Ketua/Sekretaris dapat tombol
 *
 * Akibatnya Ketua RT yang membuka /akun dari iPhone melihat kartu tanpa tombol
 * Hapus sama sekali, padahal di laptop tombolnya ada. Dilaporkan pemilik
 * aplikasi 2026-10-21 ("gw test i iphone tombol hapusnya gak ada login as
 * ketua"). Satu perubahan kecil bisa mengembalikannya, jadi perilakunya dikunci
 * di sini.
 *
 * Yang diperiksa: blok `Aksi` di dalam `Kartu` TIDAK boleh bergantung pada
 * `superadmin`. Izin per baris tetap diputuskan `izin()` di dalam `Aksi`, jadi
 * baris akun pengurus tetap tampil tanpa tombol — itu bukan urusan gerbang ini.
 */
describe("tombol aksi di kartu HP setara dengan tabel desktop", () => {
	const sumber = readFileSync(
		"src/components/settings/users-manager.tsx",
		"utf8",
	);

	/** Ambil isi fungsi `Kartu` saja, supaya `Row` tak ikut diperiksa. */
	function badanKartu(): string {
		const mulai = sumber.indexOf("function Kartu(");
		expect(mulai).toBeGreaterThan(-1);
		const akhir = sumber.indexOf("function Row(", mulai);
		expect(akhir).toBeGreaterThan(mulai);
		return sumber.slice(mulai, akhir);
	}

	it("gerbang `Aksi` di Kartu tidak memakai `superadmin`", () => {
		const kartu = badanKartu();
		// Cari baris gerbang tepat sebelum <Aksi
		const i = kartu.indexOf("<Aksi u={u} />");
		expect(i).toBeGreaterThan(-1);

		const sebelum = kartu.slice(0, i);
		// Gerbang terdekat: ekspresi ternary terakhir sebelum <Aksi
		const gerbang = sebelum.slice(sebelum.lastIndexOf("?") - 80);

		expect(gerbang).not.toContain("superadmin");
	});

	it("Kartu memakai gerbang yang sama dengan Row: `lihatSaja`", () => {
		const kartu = badanKartu();
		expect(kartu).toContain("{lihatSaja ? null : (");
	});

	it("Aksi tetap dirender di Kartu (bukan dihapus)", () => {
		expect(badanKartu()).toContain("<Aksi u={u} />");
	});
});
