import { redirect } from "next/navigation";
import { DokumenDirectory } from "@/components/dokumen/dokumen-directory";
import { DokumenUnduh } from "@/components/dokumen/dokumen-unduh";
import { auth } from "@/lib/auth";
import { bolehKelolaDokumenEfektif } from "@/lib/auth/roles";

/**
 * /dokumen — SATU halaman untuk semua urusan berkas RT.
 *
 * Dulu ada dua pintu: /formulir (unduh, publik) dan /dokumen/kelola (unggah,
 * pengurus), plus empat formulir PDF statis di repo sebagai contoh. Udi
 * 2026-09-25: "kenapa dokumennya ada 2 jenis... yang dulu dokumen print hapus
 * aja itu kan dummy". Sekarang satu halaman, satu kata: Dokumen.
 *
 * DUA WAJAH, SATU HALAMAN — sengaja begitu, bukan dua route terpisah:
 *  - pengurus → daftar lengkap + unggah/nonaktifkan (`DokumenDirectory`)
 *  - warga    → hanya daftar yang boleh diunduh (`DokumenUnduh`)
 *
 * Tanpa filter per RT (keputusan Udi 2026-09-28): "itu dokumen shared dokumen.
 * semua pengurus boleh manage. upload delete edit. termasuk ketua RW/RT. jadi
 * tidak usah ada filter per RT". Karena itu pengurus TANPA id_rt — ketua RW,
 * pengelola aplikasi — tidak lagi dipisahkan ke mode "agregat" yang justru
 * memblokir mereka dengan pesan "Kelola dokumen per RT, bukan gabungan". Dulu
 * blok itu membuat PERSIS orang yang Udi sebut (ketua RW) tidak bisa mengunggah
 * sama sekali. Sekarang semua pengurus melihat kumpulan dokumen yang sama.
 *
 * Halaman ini BUTUH sesi. Jalur publik tanpa akun tetap hidup lewat
 * `/dokumen-publik`, bukan di sini.
 */
export default async function DokumenPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");

	// Warga biasa BUKAN jalan buntu lagi: sebelumnya ia ditolak di sini dengan
	// "Hanya pengurus RT yang dapat mengelola dokumen", dan satu-satunya cara
	// mengunduh adalah /formulir. Sekarang ia mendapat daftar unduhannya.
	if (!bolehKelolaDokumenEfektif(session.user.role, session.user.status)) {
		return (
			<div className="space-y-6">
				<div>
					<h1 className="font-semibold text-2xl">Dokumen</h1>
					<p className="text-muted-foreground text-sm">
						Berkas yang dibagikan pengurus RT untuk warga. Unduh yang kamu butuh
						— tanpa perlu minta lewat pesan pribadi.
					</p>
				</div>
				<DokumenUnduh />
			</div>
		);
	}

	// SEMUA pengurus — termasuk yang tanpa id_rt (ketua RW/pengelola) —
	// mendapat pengelola yang sama. Tidak ada lagi cabang `agregat`.
	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Dokumen</h1>
				<p className="text-muted-foreground text-sm">
					Unggah formulir, pengumuman, atau surat sekali saja — warga
					mengunduhnya sendiri, tanpa minta berkas lewat pesan pribadi.
				</p>
				<p className="text-muted-foreground text-sm">
					Dokumen dipakai bersama seluruh pengurus, jadi siapa pun di antara
					kalian bisa mengunggah, menyunting, atau menonaktifkannya.
				</p>
				<p className="text-muted-foreground text-sm">
					Menonaktifkan dokumen <span className="font-medium">tidak</span>{" "}
					menghapus berkasnya: salah nonaktifkan masih bisa dipulihkan.
				</p>
			</div>
			<DokumenDirectory />
		</div>
	);
}
