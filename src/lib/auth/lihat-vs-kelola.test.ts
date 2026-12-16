import { describe, expect, it } from "vitest";
import {
	bolehKelolaAkun,
	bolehKelolaAkunEfektif,
	bolehLihatAkun,
	bolehLihatAkunEfektif,
} from "@/lib/auth/roles";

/**
 * Batas lihat vs kelola (PRD Role RW §5.3).
 *
 * Ini bukan soal penamaan. Guard lama `bolehKelolaAkunEfektif` dipakai TIGA
 * handler sekaligus (`GET`, `PATCH`, `DELETE` di `users/route.ts`). Kalau `rw`
 * ditambahkan ke sana supaya GET terbuka, PATCH dan DELETE ikut terbuka — RW
 * bisa menyetujui akun, mengubah peran, dan menghapus akun. Karena itu `rw`
 * masuk ke `BOLEH_LIHAT_AKUN`, TIDAK ke `BOLEH_KELOLA_AKUN`.
 */
describe("bolehLihatAkun vs bolehKelolaAkun — rw lihat saja", () => {
	it("rw BOLEH melihat akun", () => {
		expect(bolehLihatAkun("rw")).toBe(true);
		expect(bolehLihatAkunEfektif("rw", "aktif")).toBe(true);
	});

	it("rw TIDAK boleh mengelola — inilah yang menutup PATCH & DELETE", () => {
		// Kalau assertion ini gagal, rw bisa menyetujui/menghapus akun.
		expect(bolehKelolaAkun("rw")).toBe(false);
		expect(bolehKelolaAkunEfektif("rw", "aktif")).toBe(false);
	});

	it("ketua/sekretaris: lihat DAN kelola, tak berubah", () => {
		for (const r of ["ketua", "sekretaris"] as const) {
			expect(bolehLihatAkun(r)).toBe(true);
			expect(bolehKelolaAkun(r)).toBe(true);
		}
	});

	it("warga tidak boleh lihat maupun kelola", () => {
		expect(bolehLihatAkun("warga")).toBe(false);
		expect(bolehKelolaAkun("warga")).toBe(false);
	});

	it("superadmin keduanya (regresi: jangan sampai tertutup)", () => {
		expect(bolehLihatAkun("superadmin")).toBe(true);
		expect(bolehKelolaAkun("superadmin")).toBe(true);
	});

	it("peran tak terbaca → fail-closed di keduanya", () => {
		expect(bolehLihatAkun(undefined)).toBe(false);
		expect(bolehKelolaAkun(undefined)).toBe(false);
	});

	it("status non-aktif mencabut hak lihat (aturan peran-efektif)", () => {
		expect(bolehLihatAkunEfektif("rw", "pending")).toBe(false);
		expect(bolehLihatAkunEfektif("rw", "nonaktif")).toBe(false);
		expect(bolehLihatAkunEfektif("rw", "ditolak")).toBe(false);
	});
});
