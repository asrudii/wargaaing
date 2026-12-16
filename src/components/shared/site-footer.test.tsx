import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "@/components/shared/site-footer";

/**
 * Footer kaki halaman harus SAMA di halaman publik dan dashboard — Udi
 * 2026-10-19: "pokoknya footernya harus konsisten ya, public, dashboard".
 *
 * Sebelumnya `SiteFooter` menerima prop `pengurus` yang memblokir tombol
 * donasinya, jadi footer dashboard (superadmin) tinggal teks © sendirian
 * sementara halaman publik menampilkan teks + tombol. Dua bentuk berbeda
 * dari satu komponen yang sama — itu bug konsistensi, bukan aturan.
 *
 * Pagar ini menolak keduanya kembali: kalau ada yang mengembalikan gerbang
 * peran, testnya merah.
 */
describe("SiteFooter", () => {
	const html = renderToStaticMarkup(<SiteFooter />);

	it("mempunyai teks © dan tombol donasi — dua-duanya, tidak dipisah peran", () => {
		// Udi 2026-10-20: teks © diganti jadi "© 2026 Wargaaing" (tahun mengikuti
		// jam sistem, jadi yang diperiksa mereknya saja).
		expect(html).toMatch(/© \d{4} Wargaaing/);
		expect(html).toContain("saweria.co");
		expect(html).toContain("Dukung pembuat");
	});

	it("tidak lagi menyebut 'Sistem Informasi RT/RW'", () => {
		// Teks panjang lama sudah diganti; kalau muncul lagi berarti regresi.
		expect(html).not.toContain("Sistem Informasi RT/RW");
	});

	it("tidak menerima argumen peran lagi", () => {
		// `function SiteFooter()` tanpa parameter. Kalau ada yang mengembalikan
		// `({ pengurus })` dan men-gate rendernya, ini gagal.
		expect(SiteFooter.length).toBe(0);
	});
});
