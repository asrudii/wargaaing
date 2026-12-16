import { TombolDonasi } from "@/components/donasi/tombol-donasi";

/**
 * Kaki halaman BERSAMA — halaman publik dan halaman aplikasi (desktop).
 *
 * Udi 2026-10-19: "kok footer nya ngga konsisten, semua pakai footer yang sama
 * aja buat desktop dan halaman public. kecuali halaman dashboard mobile karena
 * ada button navbar jadi ngga ada footer". Karena itu namanya bukan
 * `PublicFooter` lagi — yang memakainya bukan cuma halaman publik.
 *
 * Di aplikasi footer ini hanya muncul dari `md` ke atas (lihat AppShell): di HP
 * bottom-bar yang memegang ruang bawah, jadi footer di sana cuma menambah tinggi.
 *
 * Footer selalu menampilkan teks © DAN tombol donasi, untuk SEMUA peran.
 *
 * Udi 2026-10-19, dua pesan berurutan: "jangan gini dong. pake button aja.
 * kaya di halaman publik", lalu "pokoknya footernya harus konsisten ya,
 * public, dashboard". Sebelumnya prop `pengurus` memblokir tombolnya, jadi
 * footer dashboard (superadmin) tinggal teks © sendirian sementara halaman
 * publik penuh — dua bentuk berbeda, persis yang dikeluhkan.
 *
 * "Satu bentuk" berarti gerbang perannya dihapus dari kaki halaman.
 *
 * Ini MEMBALIK Udi 2026-09-28 ("tombol donasi saya atau history donasi ngga
 * usah muncul di pengurus") KHUSUS untuk footer. Tombol donasi di /pengaturan
 * MASIH disembunyikan buat pengurus — aturan 2026-09-28 tetap berlaku di sana.
 * TombolDonasi tetap menerima `pengurus` secara eksplisit (tanpa nilai bawaan),
 * jadi nilai `false` di sini keputusan yang bisa dibaca, bukan lupa.
 */
export function SiteFooter() {
	const tahun = new Date().getFullYear();

	return (
		<footer className="border-t px-5 py-6 md:px-8">
			<div className="mx-auto flex w-full flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row md:max-w-none">
				<p>© {tahun} Wargaaing</p>
				{/* `pengurus={false}` di bawah: footer dibentuk sama untuk semua
			    peran — Udi 2026-10-19: "pokoknya footernya harus konsisten ya,
			    public, dashboard". Gerbang perannya keluar dari kaki halaman. */}
				<TombolDonasi pengurus={false} variasi="footer" />
			</div>
		</footer>
	);
}
