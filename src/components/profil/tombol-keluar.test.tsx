import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Pagar: tombol Keluar WAJIB di paling bawah dan berwarna merah.
 *
 * KENAPA (Udi 2026-09-28 — "tombol keluar harusnya di paling Bawah, berwarna
 * merah"):
 *
 * Tombol Keluar dulu menempel di ekor `ProfilCard`, jadi muncul MENYELIP di
 * tengah halaman — tepat di atas form Ganti Kata Sandi. Aksi yang membuang
 * sesi duduk di jalur baca pengguna, bukan di ujung halaman. Warnanya juga
 * `outline` abu-abu, menyamar sebagai aksi netral.
 *
 * Dua hal itu mudah lepas lagi saat halaman profil ditata ulang, jadi diuji:
 *   1. `ProfilCard` TIDAK boleh lagi memuat tombol keluar (tanpa ini, tombol
 *      akan muncul dua kali setelah dipindah).
 *   2. `TombolKeluar` memakai varian `destructive` (kelas `bg-destructive`).
 *
 * `signOutAction` server action tidak bisa dirender di luar request Next, jadi
 * ia diganti fungsi biasa — yang diuji hanya bentuk markup-nya.
 */
vi.mock("next/navigation", () => ({
	usePathname: () => "/profil",
}));

import { ProfilCard } from "@/components/profil/profil-card";
import { TombolKeluar } from "@/components/profil/tombol-keluar";

const WILAYAH = {
	rt: "03",
	rw: "05",
	kelurahan: "Cikalong",
	kecamatan: "Cikalong Wetan",
	kota: "Bandung Barat",
} as never;

describe("tombol Keluar di halaman profil", () => {
	it("ProfilCard TIDAK lagi memuat tombol Keluar", () => {
		const html = renderToStaticMarkup(
			ProfilCard({
				name: "asrud",
				email: "contoh.rw@uji.local",
				role: "rw",
				status: "aktif",
				wilayah: WILAYAH,
			}) as never,
		);
		expect(html).not.toContain("Keluar");
		expect(html).not.toContain("<form");
	});

	it("TombolKeluar berwarna merah (varian destructive)", () => {
		const html = renderToStaticMarkup(
			TombolKeluar({ signOutAction: async () => {} }) as never,
		);
		expect(html).toContain("Keluar");
		expect(html).toContain("bg-destructive");
		// Bukan lagi tombol netral bergaris.
		expect(html).not.toContain("text-muted-foreground");
	});

	it("TombolKeluar tetap di dalam <form> supaya server action terpanggil", () => {
		const html = renderToStaticMarkup(
			TombolKeluar({ signOutAction: async () => {} }) as never,
		);
		expect(html).toContain("<form");
		expect(html).toContain('type="submit"');
	});
});
