import { describe, expect, it } from "vitest";
import { pesanMasuk } from "./pesan-masuk";

describe("pesanMasuk", () => {
	it("kosong kalau tidak ada galat", () => {
		expect(pesanMasuk({})).toBe("");
		expect(pesanMasuk({ error: null })).toBe("");
	});

	it("CredentialsSignin = kredensial salah", () => {
		expect(
			pesanMasuk({ error: "CredentialsSignin", code: "credentials" }),
		).toMatch(/salah/);
	});

	it("galat server TIDAK menyamar jadi 'kata sandi salah'", () => {
		// Inilah bug 20 Sep: `Configuration` (kuota Sheets habis) muncul ke
		// warga sebagai "kata sandi salah", padahal sandinya benar.
		const pesan = pesanMasuk({ error: "Configuration" });
		expect(pesan).not.toMatch(/kata sandi salah/i);
		expect(pesan).toMatch(/sibuk|coba lagi/i);
	});

	it("MissingCSRF menyuruh muat ulang halaman", () => {
		expect(pesanMasuk({ error: "MissingCSRF" })).toMatch(/muat ulang/i);
	});
});
