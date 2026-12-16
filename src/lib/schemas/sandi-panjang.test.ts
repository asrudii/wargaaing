import { describe, expect, it } from "vitest";
import { daftarAkunSchema, kataSandiField } from "./akun";

/**
 * Aturan panjang kata sandi.
 *
 * DIUBAH Udi 2026-09-28: "password jangan terlalu ketat. buat minimal 5 karakter
 * aja". Sebelumnya min 8 + WAJIB huruf kecil + huruf besar + angka.
 *
 * Kenapa tes ini ada: aturan sandi itu satu-satunya gerbang yang, kalau terlalu
 * ketat, membuat WARGA SUNGGUHAN gagal mendaftar — dan yang biasanya bikin gagal
 * adalah syarat "huruf besar", bukan panjangnya. Kalau seseorang menaikkan lagi
 * aturannya tanpa sengaja, tes ini yang menahan.
 */
describe("kataSandiField — panjang minimum", () => {
	it("5 karakter diterima (batasnya persis di situ)", () => {
		expect(kataSandiField.safeParse("abcde").success).toBe(true);
	});

	it("4 karakter ditolak", () => {
		const r = kataSandiField.safeParse("abcd");
		expect(r.success).toBe(false);
		if (!r.success) expect(r.error.issues[0].message).toContain("minimal 5");
	});

	it("sandi tanpa huruf besar diterima (syarat itu sudah dibuang)", () => {
		expect(kataSandiField.safeParse("rahasia").success).toBe(true);
	});

	it("sandi angka saja diterima", () => {
		expect(kataSandiField.safeParse("12345").success).toBe(true);
	});

	it("spasi di dalam diterima — jangan menebak-nebak pola sandi orang", () => {
		expect(kataSandiField.safeParse("sandi saya").success).toBe(true);
	});

	it("batas atas 72 karakter dipertahankan (potongan hash diam-diam)", () => {
		expect(kataSandiField.safeParse("a".repeat(72)).success).toBe(true);
		expect(kataSandiField.safeParse("a".repeat(73)).success).toBe(false);
	});
});

describe("daftarAkunSchema — sandi ringkas tetap bisa daftar", () => {
	it("sandi 6 huruf kecil lolos seluruh form", () => {
		const r = daftarAkunSchema.safeParse({
			nama: "Budi Santoso",
			username: "budi",
			email: "Budi@Example.com",
			kata_sandi: "rahasia",
		});
		expect(r.success).toBe(true);
	});

	it("sandi 4 karakter ditolak di level form", () => {
		const r = daftarAkunSchema.safeParse({
			nama: "Budi Santoso",
			username: "budi",
			email: "budi@example.com",
			kata_sandi: "abcd",
		});
		expect(r.success).toBe(false);
	});
});
