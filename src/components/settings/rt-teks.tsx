"use client";

/**
 * RT pemilik akun, ditampilkan sebagai TEKS — bukan pemilih.
 *
 * Permintaan pemilik aplikasi (28 Sep): "superadmin dan pengurus rw ngga usah
 * ada pilihan rt di list akun". Dua peran itu dua-duanya MELIHAT lintas RT
 * (superadmin mengelola aplikasi; `rw` wilayahnya seluruh RW — PRD Role RW §4),
 * jadi menawarkan satu pilihan RT per baris menyesatkan: seolah wilayah mereka
 * satu RT.
 *
 * Mengaitkan akun ke RT tetap bisa lewat dialog Tambah Akun, yang memakai
 * `perluRt` sehingga peran tanpa RT tidak ditawari pilihan RT.
 *
 * Informasinya TIDAK dihapus, hanya kontrolnya. Akun tanpa RT tak bisa membuka
 * data apa pun, jadi keadaan itu ditandai jelas — bukan dibiarkan kosong.
 *
 * Komponen ini sengaja murni (tanpa hook) supaya bisa diuji dengan
 * `renderToStaticMarkup`, sama seperti `peringatan-sandi-awal.test.tsx` —
 * repo ini tidak punya jsdom/@testing-library.
 */
export type RtPilihan = { id_rt: string; nama_rt: string };

export function RtTeks({
	idRt,
	daftarRt = [],
}: {
	idRt: string | null;
	daftarRt?: RtPilihan[];
}) {
	if (!idRt) {
		return (
			<span className="text-muted-foreground text-sm italic">Belum ada RT</span>
		);
	}
	// Daftar RT kosong untuk pengurus RW (server tak mengirimnya), jadi jangan
	// bergantung padanya — jatuh ke id-nya sendiri.
	const namaRt = daftarRt.find((t) => t.id_rt === idRt)?.nama_rt;
	return <span className="text-sm">{namaRt || `RT ${idRt}`}</span>;
}
