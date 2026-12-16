import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import { PanduanTabs } from "@/components/panduan/panduan-tabs";

export const metadata: Metadata = {
	title: "Panduan — Dayamekar",
	description: "Panduan penggunaan aplikasi untuk warga dan pengurus RT.",
};

/**
 * Panduan DI DALAM aplikasi (dashboard).
 *
 * Udi 2026-10-21: "bisa ngga halaman panduan di dashboard beda dengan yang di
 * publik. jadi ngga usah keluar dari dashboard dulu. tapi gunakan content yang
 * sama".
 *
 * Jadi ini route TERPISAH dari `/panduan` (publik), bukan pengalihan. Bedanya
 * cuma kerangka:
 *
 *   /panduan      → PublicShell + PublicNavbar + footer publik
 *   /panduan-app  → AppShell (sidebar/bottom-nav dashboard), tanpa footer
 *
 * Nama route-nya `panduan-app`, BUKAN `(app)/panduan`. Route group `(app)` tidak
 * ikut ke URL, jadi `(app)/panduan` akan resolve ke `/panduan` dan bertabrakan
 * dengan halaman publik — Turbopack menolaknya dengan "two parallel pages that
 * resolve to the same path". Suffix `-app` menjaga keduanya terpisah.
 *
 * Isinya SENGAJA satu komponen yang sama (`PanduanTabs`). Kalau nanti materinya
 * diperbarui, kedua halaman ikut berubah sekaligus — tidak ada dua salinan yang
 * bisa berbeda. Jangan menyalin isi panduan ke sini.
 *
 * Tombol "Kembali ke Dashboard" tidak dipasang: sidebar dan bottom-nav sudah
 * memuat jalan pulang, sama seperti halaman /profil.
 */
export default function PanduanDashboardPage() {
	return (
		<div className="space-y-6">
			<div>
				<h1 className="flex items-center gap-2 font-semibold text-2xl">
					<BookOpen className="size-6 text-primary" aria-hidden />
					Panduan Penggunaan
				</h1>
				<p className="mt-1 text-muted-foreground text-sm">
					Cara memakai aplikasi. Pilih tab sesuai peranmu.
				</p>
			</div>

			<PanduanTabs />
		</div>
	);
}
