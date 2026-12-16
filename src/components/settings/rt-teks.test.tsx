import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RtTeks } from "./rt-teks";

/**
 * Daftar akun (`/akun`) menampilkan RT sebagai TEKS, bukan pemilih.
 *
 * Permintaan pemilik aplikasi (28 Sep): "superadmin dan pengurus rw ngga usah
 * ada pilihan rt di list akun". Test ini mengunci dua sisi:
 *   1. tidak ada `<select>`/combobox RT sama sekali, dan
 *   2. informasinya TIDAK hilang — RT tetap terbaca sebagai teks.
 *
 * Sisi (2) sengaja diuji karena cara termudah "menghapus pemilih RT" adalah
 * menghapus kolomnya, dan itu menghilangkan informasi yang dibutuhkan pengurus
 * (akun ini terikat RT mana?). Yang diminta adalah menghapus KONTROLNYA saja.
 */
const DAFTAR_RT = [
	{ id_rt: "01", nama_rt: "RT 01" },
	{ id_rt: "02", nama_rt: "RT 02" },
];

describe("RtTeks — RT sebagai teks, bukan pemilih", () => {
	it("menampilkan nama RT sebagai teks biasa", () => {
		const html = renderToStaticMarkup(
			createElement(RtTeks, { idRt: "01", daftarRt: DAFTAR_RT }),
		);
		expect(html).toContain("RT 01");
	});

	it("TIDAK merender <select> maupun combobox", () => {
		const html = renderToStaticMarkup(
			createElement(RtTeks, { idRt: "01", daftarRt: DAFTAR_RT }),
		);
		expect(html).not.toContain("<select");
		expect(html).not.toContain("combobox");
	});

	it("akun tanpa RT ditandai jelas, bukan dibiarkan kosong", () => {
		// Akun tanpa RT tak bisa membuka data apa pun — keadaannya harus
		// terbaca, supaya pengurus tahu ada yang perlu dibereskan.
		const html = renderToStaticMarkup(
			createElement(RtTeks, { idRt: null, daftarRt: DAFTAR_RT }),
		);
		expect(html).toContain("Belum ada RT");
	});

	it("tidak melempar saat daftar RT kosong (kasus pengurus RW)", () => {
		// Pengurus RW menerima `rt: []` dari server. Kalau komponen mengindeks
		// `daftarRt[0]` tanpa penjagaan, halaman akunnya mati.
		const html = renderToStaticMarkup(
			createElement(RtTeks, { idRt: "01", daftarRt: [] }),
		);
		expect(html).toContain("01");
	});
});
