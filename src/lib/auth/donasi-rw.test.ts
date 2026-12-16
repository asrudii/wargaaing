import { describe, expect, it } from "vitest";
import { bolehKelolaDonasiEfektif, PENGURUS } from "@/lib/auth/roles";

/**
 * Donasi RT = PRIVAT PER RT: `rw` TIDAK boleh mengelolanya.
 *
 * Udi, 2026-09-30: "ketua rw tidak bisa open donasi?" → sempat dibuka untuk rw.
 * Udi, 2026-10-01: "rw ngga bisa manage donasi tiap RT bro itu privasi per rt"
 * → keputusan itu DIBATALKAN, dan tes ini yang menjaganya.
 *
 * Kegiatan donasi tingkat RW tetap ada, tapi lewat jalur sendiri (tab global),
 * bukan dengan memberi `rw` hak atas baris milik RT.
 *
 * Dijaga di sini supaya dua kekeliruan berikut tidak terulang:
 *  1. memberi `rw` izin dengan menambahkannya ke `PENGURUS` (membuka kewenangan
 *     setujui-pendaftar/ubah-peran yang dilarang PRD §4), atau
 *  2. memasukkan `rw` lagi ke fungsi ini saat merapikan izin donasi.
 */
describe("bolehKelolaDonasiEfektif", () => {
	it("rw yang aktif → TIDAK boleh kelola donasi RT (privasi per RT)", () => {
		expect(bolehKelolaDonasiEfektif("rw", "aktif")).toBe(false);
	});

	it("rw belum aktif → tetap TIDAK boleh", () => {
		expect(bolehKelolaDonasiEfektif("rw", "pending")).toBe(false);
		expect(bolehKelolaDonasiEfektif("rw", "ditolak")).toBe(false);
		expect(bolehKelolaDonasiEfektif("rw", undefined)).toBe(false);
	});

	it("pengurus RT tetap boleh (tidak ada regresi)", () => {
		expect(bolehKelolaDonasiEfektif("ketua", "aktif")).toBe(true);
		expect(bolehKelolaDonasiEfektif("sekretaris", "aktif")).toBe(true);
		expect(bolehKelolaDonasiEfektif("superadmin", "aktif")).toBe(true);
	});

	it("warga → TIDAK boleh, walau aktif", () => {
		expect(bolehKelolaDonasiEfektif("warga", "aktif")).toBe(false);
		expect(bolehKelolaDonasiEfektif(undefined, "aktif")).toBe(false);
	});

	it("pengurus yang belum aktif → TIDAK boleh", () => {
		expect(bolehKelolaDonasiEfektif("ketua", "pending")).toBe(false);
	});

	/**
	 * INI yang paling penting: `rw` TIDAK boleh ikut `PENGURUS`.
	 * `PENGURUS` dipakai bersama `bolehApproveEfektif` dan pengelola akun;
	 * menambah `rw` di sana diam-diam memberinya kewenangan menyetujui
	 * pendaftar dan mengubah peran — dilarang PRD §4.
	 */
	it("'rw' TIDAK ada di PENGURUS — izinnya lewat fungsi terpisah", () => {
		expect(PENGURUS).not.toContain("rw");
		expect(PENGURUS).toEqual(["sekretaris", "ketua", "superadmin"]);
	});
});
