import type { ReactNode } from "react";
import { PublicNavbar } from "@/components/shared/public-navbar";
import { SiteFooter } from "@/components/shared/site-footer";
import { auth } from "@/lib/auth";

/**
 * Kerangka halaman publik (tanpa login): navbar dan isi sama-sama penuh
 * selebar layar di desktop (Udi 2026-10-20: "di desktop aku mau content nya
 * full width"). Sebelumnya isi dibatasi `max-w-5xl`.
 *
 * Tautan kembali ke beranda ada di PublicHeader tiap halaman.
 *
 * Halaman di `PublicShell` TIDAK menendang pengurus — `/panduan` dan
 * `/dokumen-publik` memang berguna untuk mereka.
 *
 * Footer tidak lagi menerima kabar peran dari sini (Udi 2026-10-19: "pokoknya
 * footernya harus konsisten ya, public, dashboard"). Kaki halaman dibentuk sama
 * untuk semua orang; lihat `site-footer.tsx`.
 */
export async function PublicShell({ children }: { children: ReactNode }) {
	const session = await auth();
	return (
		<div className="flex min-h-svh flex-1 flex-col">
			<PublicNavbar signedIn={Boolean(session?.user)} />
			{/* Padding di <main>, batas lebar di anaknya — susunan yang sama dengan
			    AppShell, supaya kolom isinya benar-benar 1024px di dua-duanya, bukan
			    1024px dikurangi padding di salah satu sisi. */}
			<main className="flex-1 px-5 py-8 md:px-8 md:py-10">
				<div className="mx-auto w-full md:max-w-none">{children}</div>
			</main>
			{/* Kaki halaman — bentuknya sama untuk semua peran. */}
			<SiteFooter />
		</div>
	);
}
