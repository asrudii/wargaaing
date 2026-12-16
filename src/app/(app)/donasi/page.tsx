import { redirect } from "next/navigation";
import { DonasiDirectory } from "@/components/donasi/donasi-directory";
import { Kosong } from "@/components/shared/state";
import { auth } from "@/lib/auth";
import {
	bolehKelolaDonasiEfektif,
	bolehKelolaDonasiRw,
} from "@/lib/auth/roles";

/**
 * /donasi — pengurus mengelola kegiatan donasi
 * (PRD-eRTe-Donasi-Per-Event-v1.0 §4.1).
 *
 * Uang donasi TERPISAH dari kas RT (§9.3): halaman ini tidak menyentuh tab
 * `kas`, dan saldo kas tidak berubah karena donasi. Karena itu halaman /kas
 * menautkan ke sini — supaya warga tidak salah paham bahwa kas sudah seluruh
 * uang RT.
 *
 * Guard di sini mencerminkan guard API-nya: menyembunyikan menu bukan kontrol
 * akses.
 */
export default async function DonasiPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");

	if (
		!bolehKelolaDonasiEfektif(session.user.role, session.user.status) &&
		!bolehKelolaDonasiRw(session.user.role, session.user.status)
	) {
		return (
			<Kosong
				ikon="donasi"
				judul="Hanya pengurus RT atau RW yang dapat mengelola donasi."
				petunjuk="Kegiatan donasi privat per pemilik: pengurus RT melihat RT-nya, pengurus RW melihat kegiatan RW sendiri."
			/>
		);
	}

	return (
		<div className="space-y-6">
			{/* Tanpa tombol "Donasi Saya": riwayat donasi sendiri itu urusan
			    WARGA, bukan pengurus (Udi 2026-09-30, "donasi saya itu cuma
			    buat warga"). Halaman /donasi-warga tetap punya tombolnya.
			    Rute /donasi-saya sendiri TIDAK dihapus — notifikasi status
			    donasi menautkan ke sana untuk semua peran. */}
			<div>
				<h1 className="font-semibold text-2xl">Donasi</h1>
				<p className="text-muted-foreground text-sm">
					Donasi untuk kegiatan tertentu, mis. 17 Agustus atau perbaikan masjid.
					Uang donasi dicatat{" "}
					<span className="font-medium">terpisah dari kas RT</span> — saldo kas
					tidak berubah karena donasi.
				</p>
			</div>
			<DonasiDirectory />
		</div>
	);
}
