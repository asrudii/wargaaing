import { randomBytes, scryptSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
	hashPassword,
	masihSandiAwal,
	SANDI_AWAL,
	verifyPassword,
} from "./password";

/**
 * Kenapa test ini ada: `masihSandiAwal()` menentukan apakah peringatan "ganti
 * sandimu" muncul. Kalau ia salah mengembalikan `true`, warga yang sudah ganti
 * sandi terus disuruh ganti (dan lama-lama diabaikan — peringatan yang selalu
 * menyala sama saja tidak ada). Kalau salah `false`, sandi default `123456`
 * lewat tanpa peringatan sama sekali.
 */

/** Hash dengan garam acak — meniru hash() sungguhan, bukan pola tetap. */
function hashAcak(sandi: string): string {
	const salt = randomBytes(16);
	return `${salt.toString("hex")}:${scryptSync(sandi, salt, 64).toString("hex")}`;
}

describe("hashPassword / verifyPassword", () => {
	it("menerima sandi yang benar", () => {
		const h = hashPassword("Rahasia123");
		expect(verifyPassword("Rahasia123", h)).toBe(true);
	});

	it("menolak sandi yang salah", () => {
		const h = hashPassword("Rahasia123");
		expect(verifyPassword("Rahasia124", h)).toBe(false);
		expect(verifyPassword("", h)).toBe(false);
		expect(verifyPassword("rahasia123", h)).toBe(false); // beda huruf besar
	});

	it("garam berbeda tiap panggilan — hash dua sandi sama tidak identik", () => {
		expect(hashPassword("sama")).not.toBe(hashPassword("sama"));
	});

	it("hash rusak/kosong ditolak tanpa melempar", () => {
		// Format salah jangan bikin 500 — akun dengan hash rusak harus gagal
		// login, bukan mematikan seluruh route.
		for (const rusak of [
			"",
			":",
			"tanpa-titik-dua",
			":hashsaja",
			"saltsaja:",
		]) {
			expect(() => verifyPassword("apa saja", rusak)).not.toThrow();
			expect(verifyPassword("apa saja", rusak)).toBe(false);
		}
	});
});

describe("masihSandiAwal", () => {
	it("true untuk hash dari sandi awal", () => {
		expect(masihSandiAwal(hashAcak(SANDI_AWAL))).toBe(true);
		expect(masihSandiAwal(hashPassword(SANDI_AWAL))).toBe(true);
	});

	it("false untuk sandi yang sudah diganti", () => {
		expect(masihSandiAwal(hashPassword("SudahGanti123"))).toBe(false);
		expect(masihSandiAwal(hashAcak("1234567"))).toBe(false); // beda satu digit
		expect(masihSandiAwal(hashAcak("12345"))).toBe(false);
	});

	it("false untuk hash kosong — akun Google tidak pernah kena peringatan", () => {
		// Akun Google-only tidak punya hash. Kalau ini `true`, mereka disuruh
		// ganti sandi yang tidak pernah ada.
		expect(masihSandiAwal("")).toBe(false);
	});

	it("mengenali sandi awal apa pun garamnya", () => {
		// Peringatan harus jalan untuk akun LAMA (dibuat sebelum fitur ini),
		// yang hash-nya memakai garam berbeda-beda. Karena itu perbandingan
		// lewat verify, bukan menyamakan string hash.
		for (let i = 0; i < 5; i++) {
			expect(masihSandiAwal(hashAcak(SANDI_AWAL))).toBe(true);
		}
	});
});
