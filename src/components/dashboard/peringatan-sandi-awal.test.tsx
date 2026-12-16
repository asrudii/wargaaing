import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PeringatanSandiAwal } from "./peringatan-sandi-awal";

// Komponen ini menjatuhkan /dashboard di produksi untuk akun rw aktif:
// React #441, digest 3472734815, tepat di elemen ke-20 (antara HomeHero dan
// NotifikasiPanel) — yaitu baris `{sandiMasihAwal ? <PeringatanSandiAwal /> : null}`.
//
// Sebabnya: rantai server→client. Berkas ini TIDAK punya "use client", jadi ia
// Server Component; ia memanggil <Peringatan> (dari shared/state.tsx) yang
// PUNYA "use client", dan <Peringatan> merender <Button> yang di ui/button.tsx
// TIDAK punya "use client" walau menarik `Slot.Root` dari paket client
// `radix-ui`. `Slot.Root` itulah `$Sreact.forward_ref` yang muncul di payload
// RSC tepat sebelum digest — server mencoba menyerialkannya dan gagal.
//
// Kenapa lolos sampai produksi: repo ini tidak punya jsdom maupun
// @testing-library/react, dan tidak ada satu pun test yang MERENDER komponen.
// Semua test lama menguji fungsi, bukan render. `react-dom/server` sudah
// tersedia dan justru itu yang dipakai produksi, jadi test ini mengujinya
// dengan cara yang sama.
//
// Yang dijaga test ini bukan "komponennya tampil cantik", tapi "komponennya
// bisa dirender di server tanpa melempar" — karena itulah kegagalan nyatanya.

describe("PeringatanSandiAwal — dapat dirender di server", () => {
	it("tidak melempar saat dirender (bentuk yang menjatuhkan /dashboard)", () => {
		expect(() =>
			renderToStaticMarkup(createElement(PeringatanSandiAwal)),
		).not.toThrow();
	});

	it("memuat ajakan mengganti sandi dan jalan keluarnya", () => {
		const html = renderToStaticMarkup(createElement(PeringatanSandiAwal));
		expect(html).toContain("123456");
		expect(html).toContain("Ganti Kata Sandi");
		// Jalan keluar harus ke halaman ganti sandi, bukan halaman lain — dan
		// harus berupa Link (navigasi klien), bukan <a> mentah.
		expect(html).toContain('href="/profil"');
	});

	it("memakai <Peringatan> bersama, bukan blok amber tulis-tangan", () => {
		// Standar repo (Udi 20 Sep): semua empty state/blok peringatan component
		// base. Kelas amber ditulis DI state.tsx, jadi komponen ini tidak boleh
		// mengandung kelas amber sendiri — kalau nanti ditulis ulang dan
		// menyalin kelasnya, warnanya akan menyimpang diam-diam.
		const html = renderToStaticMarkup(createElement(PeringatanSandiAwal));
		expect(html).toContain("border-amber-500/40");
	});

	it("teksnya peringatan, bukan paksaan (keputusan pemilik produk)", () => {
		// "peringatan saja terus ada CTA ke halaman ganti password di profile.
		// kalo akun google biarin aja" — jadi jangan pernah jadi gerbang.
		const html = renderToStaticMarkup(createElement(PeringatanSandiAwal));
		expect(html).not.toContain("harus");
	});

	it("TIDAK menarik paket client (Slot.Root dari radix-ui)", async () => {
		// Inti perbaikan. Kalau seseorang mengembalikan `<Button asChild>` di
		// sini, komponen ini kembali menarik `radix-ui` dari Server Component
		// dan /dashboard mati lagi untuk akun yang sandinya masih default —
		// persis keadaan yang menjatuhkan produksi (digest 3472734815).
		//
		// Diperiksa lewat isi berkas, bukan render, karena yang berbahaya
		// adalah IMPOR-nya: rantai server→client yang menyusup, bukan nilai
		// yang keluar. `Link` dari next/link aman (ia memang untuk itu).
		const { readFileSync } = await import("node:fs");
		const { fileURLToPath } = await import("node:url");
		const isi = readFileSync(
			fileURLToPath(new URL("./peringatan-sandi-awal.tsx", import.meta.url)),
			"utf8",
		);
		// Buang komentar dulu — kata "Button" di dokumentasi bukan impor.
		const kode = isi.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
		expect(kode).not.toMatch(/from ["']@\/components\/ui\/button["']/);
		expect(kode).not.toMatch(/radix-ui/);
		expect(kode).toContain('from "next/link"');
	});
});
