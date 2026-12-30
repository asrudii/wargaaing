import { History } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DonasiDirectory } from "@/components/donasi/donasi-directory";
import { DonasiWargaDirectory } from "@/components/donasi/donasi-warga-directory";
import { Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";

/**
 * /donasi-warga — daftar donasi untuk WARGA (§7), DAN jalur KELOLA bagi
 * pengurus RW.
 *
 * Halaman terpisah dari /donasi, bukan sekadar sembunyikan tombol: bentuk
 * respons jalur pengurus membawa kolom operasional (email pemberi, email
 * pengurus), dan warga tidak boleh menerimanya sama sekali.
 *
 * Ketua RW memakai halaman INI sebagai jalur kelolanya (menu "Donasi RW"),
 * jadi ia harus mendapat komponen KELOLA yang sama dengan pengurus RT —
 * dulu ia mendapat tampilan lihat-saja milik warga, lengkap tanpa tombol
 * "Buka donasi" (laporan Udi 2026-10-04: "harusnya kan ketua rw bisa
 * Kelola, seperti ketua rt tampilan Kelola-nya"). Membiarkan RW di jalur
 * baca-saja bukan sekadar tampilan salah — fitur donasi RW jadi tak bisa
 * dipakai sama sekali oleh pemiliknya.
 */
export default async function DonasiWargaPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");

	/*
	 * Pengurus RW mengelola donasi MILIK RW, bukan donasi RT — dan RW memang
	 * tidak punya `id_rt` (wilayahnya dari env, lihat `rwAkunSesi`). Pagar
	 * `idRt` di bawah dulu menolak SETIAP akun RW dengan "Akunmu belum
	 * terhubung ke RT mana pun" (laporan Udi 2026-10-04), padahal API-nya
	 * sendiri sudah melayani `rw` lewat cabang `rw && kodeRw`.
	 *
	 * Jadi RW diloloskan di sini dan diserahkan ke API — di sanalah keputusan
	 * sebenarnya, termasuk gagal-tertutup kalau wilayah RW belum diatur
	 * (`RW_TAK_TERDEFINISI`). Menyembunyikan halaman bukan kontrol akses.
	 */
	const rw = session.user.role === "rw";
	if (!rw && !session.user.idRt) {
		return (
			<Kosong
				ikon="donasi"
				judul="Akunmu belum terhubung ke RT mana pun."
				petunjuk="Hubungi pengurus RT supaya akunmu ditautkan. Setelah itu daftar donasi muncul di sini."
			/>
		);
	}

	return (
		<div className="space-y-6">
			{/* Riwayat donasi sendiri dulu punya entri nav sendiri di samping menu
			    ini — dua baris menu untuk satu urusan (Udi 2026-09-24). Sekarang
			    jadi tombol kecil di sini: tujuannya sesekali, bukan harian. */}
			<div className="flex items-start justify-between gap-3">
				<div>
					<h1 className="font-semibold text-2xl">Donasi</h1>
					<p className="text-muted-foreground text-sm">
						{/* Sebut "wilayah" untuk akun RW: donasi RW milik wilayah, bukan
						    satu RT — menyebut "RT ini" membuat ketua RW mengira dirinya
						    di halaman yang salah. */}
						{/* Pengurus RW juga TIDAK mendapat tombol riwayat "Donasi Saya":
						    itu urusan warga, sama seperti jalur pengurus RT (Udi
						    2026-09-30). Kalimatnya menyebut kelola, bukan sekadar lihat. */}
						{rw ? (
							<>
								Donasi untuk kegiatan di wilayah RW-mu, mis. 17 Agustus atau
								perbaikan masjid. Uang donasi dicatat terpisah dari kas. Donasi
								RT tetap privat per RT dan tidak tampil di sini.
							</>
						) : (
							<>
								Kegiatan yang sedang mengumpulkan donasi di RT ini. Uang donasi
								dicatat terpisah dari kas RT.
							</>
						)}
					</p>
				</div>
				{/* Tombol riwayat hanya untuk warga: RW di halaman ini sedang
				    mengelola, bukan berdonasi. */}
				{rw ? null : (
					<Button asChild variant="outline" size="sm" className="shrink-0">
						<Link href="/donasi-saya">
							<History className="size-4" />
							Donasi Saya
						</Link>
					</Button>
				)}
			</div>
			{rw ? <DonasiDirectory /> : <DonasiWargaDirectory />}
		</div>
	);
}
