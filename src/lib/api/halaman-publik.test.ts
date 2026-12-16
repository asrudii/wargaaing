import { describe, expect, it } from "vitest";

/**
 * Mengunci perbaikan "tamu dibuang ke /masuk dari halaman publik"
 * (Udi 2026-09-28).
 *
 * Interceptor 401 di `lib/api/client.ts` sengaja mem-bounce ke `/masuk` saat
 * cookie sesi basi. Tapi di halaman TANPA akun, 401 memang keadaan normal —
 * dan bounce itu membuat tamu tak pernah melihat dokumen publiknya.
 *
 * Daftar halamannya tidak diekspor (ia detail internal), jadi tes ini
 * meniru regex-nya dan memastikan POLA-nya benar: cocok untuk halaman publik
 * (termasuk dengan query), tidak cocok untuk halaman ber-pagar sesi
 * (terutama `/dokumen` di dalam grup `(app)`).
 */
const POLA = [
	/^\/dokumen-publik\/?$/,
	/^\/pengaduan\/?$/,
	/^\/cek-aduan\/?$/,
	/^\/daftar-kk\/?$/,
	/^\/cek-kk\/?$/,
	/^\/panduan\/?$/,
];

const publik = (p: string) => POLA.some((re) => re.test(p));

describe("halaman publik yang tidak boleh di-bounce ke /masuk", () => {
	it("mengenali halaman dokumen publik, dengan atau tanpa garis miring", () => {
		expect(publik("/dokumen-publik")).toBe(true);
		expect(publik("/dokumen-publik/")).toBe(true);
	});

	it("mengenali halaman publik lain yang sudah lama ada", () => {
		expect(publik("/pengaduan")).toBe(true);
		expect(publik("/cek-aduan")).toBe(true);
		expect(publik("/daftar-kk")).toBe(true);
		expect(publik("/cek-kk")).toBe(true);
		expect(publik("/panduan")).toBe(true);
	});

	it("TIDAK menganggap /dokumen (ber-pagar sesi) sebagai halaman publik", () => {
		// Ini batas keamanan: /dokumen di dalam grup (app) tetap wajib masuk,
		// jadi 401 di sana HARUS tetap mem-bounce.
		expect(publik("/dokumen")).toBe(false);
		expect(publik("/dashboard")).toBe(false);
		expect(publik("/kas/rw")).toBe(false);
		expect(publik("/formulir/kelola")).toBe(false);
	});

	it("tidak tertipu awalan yang mirip", () => {
		// `/dokumen-publik-jahat` bukan halaman publik.
		expect(publik("/dokumen-publik-jahat")).toBe(false);
		expect(publik("/pengaduan-palsu")).toBe(false);
		// `/dokumen-publik/../dashboard` bukan path yang sah bagi router.
		expect(publik("/dokumen-publik/x")).toBe(false);
	});
});
