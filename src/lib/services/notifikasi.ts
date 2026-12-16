import { STATUS_SURAT } from "@/lib/schemas/surat";
import { listKontribusiSaya } from "@/lib/services/donasi";
import { countAduanBaru } from "@/lib/services/pengaduan";
import { countSuratMenunggu, listSuratMilik } from "@/lib/services/surat";
import type { Row } from "@/lib/sheets/repo";
import { listUsers, type User } from "@/lib/sheets/users";

/** Satu baris notifikasi di dashboard. */
export type Notifikasi = {
	/** Stabil per jenis+objek, dipakai sebagai key React. */
	id: string;
	judul: string;
	detail: string;
	href: string;
	/** Menentukan warna & ikon di UI. */
	nada: "kerja" | "baik" | "tolak";
};

/** Bahan mentah yang dibutuhkan penyusun notifikasi. */
export type BahanNotifikasi = {
	/** Antrean kerja pengurus. 0 kalau bukan pengurus. */
	suratMenunggu: number;
	aduanBaru: number;
	/** Pendaftar warga menunggu approve. 0 kalau tidak berwenang. */
	pendaftarPending: number;
	/** Surat milik pengguna sendiri, terbaru dulu. */
	suratSaya: {
		nomor_tiket: string;
		jenis_surat: string;
		status_surat: string;
		nomor_surat: string;
		catatan_pengurus: string;
		dibuat_pada: string;
	}[];
	/** Donasi milik pengguna sendiri, terbaru dulu (lihat `listKontribusiSaya`). */
	donasiSaya: {
		id_kontribusi: string;
		tanggal: string;
		nominal: string;
		status: string;
		catatan_pengurus: string;
		/** Cap waktu server saat pengurus memutus; "" selama masih MENUNGGU. */
		diverifikasi_pada: string;
	}[];
};

/** Kabar surat sendiri hanya untuk permohonan sebulan terakhir. */
export const UMUR_KABAR_HARI = 30;
/** Batas kabar surat sendiri, supaya daftar tidak jadi riwayat panjang. */
const MAKS_KABAR = 3;

/**
 * Sempitkan baris riwayat donasi ke kolom yang benar-benar dipakai notifikasi.
 * `listKontribusiSaya` mengembalikan Row penuh; memetakannya di sini menjaga
 * `BahanNotifikasi` tetap menyebut kolomnya satu per satu — kalau tidak, satu
 * `Row[]` membuat setiap salah tulis nama kolom lolos ke produksi diam-diam.
 *
 * Diekspor supaya jalur ini bisa diuji utuh (riwayat warga → notifikasi);
 * tanpa itu tes harus menyalin penyaringannya dan salinannya bisa menyimpang.
 */
export function kolomDonasiSaya(rows: Row[]): BahanNotifikasi["donasiSaya"] {
	return (
		rows
			// Baris koreksi (storno) dan baris yang sudah dikoreksi BUKAN donasi
			// baru — mengabarkan "donasi diterima" untuk keduanya cuma bikin warga
			// mengira uangnya bertambah dua kali.
			//
			// Donasi yang DIBATALKAN karena itu TIDAK dikabarkan di sini, sengaja:
			// kabar "ditolak" berarti pengurus menolak klaim yang belum dibayar,
			// sedangkan koreksi berarti uang yang sudah diterima ditarik kembali —
			// kalimatnya beda, dan mencampurnya membuat warga salah paham. Yang
			// warga lihat: barisnya dicoret di /donasi-saya lengkap dengan alasan
			// pengurus (`_catatan_koreksi`), bukan kabar palsu "sudah diterima".
			.filter((r) => r.is_storno !== "TRUE" && r._tercoret !== "TRUE")
			.map((r) => ({
				id_kontribusi: r.id_kontribusi ?? "",
				tanggal: r.tanggal ?? "",
				nominal: r.nominal ?? "",
				status: r.status ?? "",
				catatan_pengurus: r.catatan_pengurus ?? "",
				diverifikasi_pada: r.diverifikasi_pada ?? "",
			}))
	);
}

/**
 * Susun daftar notifikasi. Fungsi murni — semua I/O dilakukan pemanggilnya,
 * supaya urutan & pemilihan pesan bisa diuji tanpa menyentuh Sheets.
 *
 * Urutan sengaja: yang menghambat orang lain dulu (antrean kerja pengurus),
 * baru kabar tentang diri sendiri. Daftar kosong berarti tidak ada apa-apa —
 * pemanggil tidak merender wadahnya sama sekali, bukan menampilkan "0 item".
 *
 * ponytail: tanpa status "sudah dibaca" — kabar surat hilang sendiri setelah
 * UMUR_KABAR_HARI. Tambah kolom `notifikasi_dibaca_pada` di tab users kalau
 * warga mulai mengeluh kabar lama menempel.
 */
export function susunNotifikasi(
	b: BahanNotifikasi,
	now = new Date(),
): Notifikasi[] {
	const out: Notifikasi[] = [];

	if (b.suratMenunggu > 0) {
		out.push({
			id: "surat-menunggu",
			judul: `${b.suratMenunggu} permohonan surat menunggu persetujuan`,
			detail: "Warga tidak bisa mencetak sebelum kamu menyetujui.",
			href: "/surat/antrean",
			nada: "kerja",
		});
	}

	if (b.aduanBaru > 0) {
		out.push({
			id: "aduan-baru",
			judul: `${b.aduanBaru} aduan baru dari warga`,
			detail: "Belum ada yang menindaklanjuti.",
			href: "/aduan",
			nada: "kerja",
		});
	}

	if (b.pendaftarPending > 0) {
		out.push({
			id: "pendaftar-pending",
			judul: `${b.pendaftarPending} warga menunggu persetujuan akun`,
			detail: "Sebelum disetujui, mereka belum bisa mengajukan surat.",
			href: "/pendaftar",
			nada: "kerja",
		});
	}

	// Kabar tentang surat sendiri. Tanpa ini warga harus membuka Surat Saya
	// untuk tahu permohonannya sudah diputus atau belum.
	const batas = now.getTime() - UMUR_KABAR_HARI * 86_400_000;
	const baru = b.suratSaya
		.filter((s) => {
			const t = Date.parse(s.dibuat_pada);
			// Tanggal tak terbaca: tetap tampilkan, jangan diam-diam menelan kabar.
			return Number.isNaN(t) || t >= batas;
		})
		.slice(0, MAKS_KABAR);

	for (const s of baru) {
		if (s.status_surat === STATUS_SURAT.DISETUJUI) {
			out.push({
				id: `surat-siap-${s.nomor_tiket}`,
				judul: `${s.jenis_surat} sudah disetujui`,
				detail: s.nomor_surat
					? `Nomor ${s.nomor_surat}. Cetak, lalu minta tanda tangan dan cap RT.`
					: "Sudah bisa dicetak dari Surat Saya.",
				href: "/surat/saya",
				nada: "baik",
			});
		} else if (s.status_surat === STATUS_SURAT.DITOLAK) {
			out.push({
				id: `surat-tolak-${s.nomor_tiket}`,
				judul: `${s.jenis_surat} ditolak pengurus`,
				detail: s.catatan_pengurus || "Tanpa catatan dari pengurus.",
				href: "/surat/saya",
				nada: "tolak",
			});
		}
	}

	// Kabar tentang donasi sendiri (§6.5). Hanya KEPUTUSAN pengurus yang
	// dikabarkan: donasi MENUNGGU sudah diketahui warga karena dia sendiri yang
	// mengirimnya — pola yang sama dengan surat.
	//
	// Saring DULU baru potong: riwayat warga bisa berisi banyak baris MENUNGGU
	// di depan (dia baru mencatat tiga donasi), dan `slice` di depan mereka akan
	// memakan seluruh jatah kabar sampai donasi yang sudah diputus tak pernah
	// muncul.
	const batasDonasi = now.getTime() - UMUR_KABAR_HARI * 86_400_000;
	const putusanDonasi = b.donasiSaya
		.filter((d) => {
			// Diukur dari KEPUTUSAN pengurus, bukan dari `tanggal` yang warga ketik
			// di formulir: RT yang mencocokkan mutasi akhir bulan memutuskan hari
			// ini atas transfer 40 hari lalu, dan kabarnya tetap harus sampai.
			// `tanggal` cuma cadangan untuk baris lama yang belum punya cap waktu.
			const t = Date.parse(d.diverifikasi_pada || d.tanggal);
			return (
				(d.status === "DIVERIFIKASI" || d.status === "DITOLAK") &&
				// Tanggal tak terbaca: tetap tampilkan, jangan diam-diam menelan
				// kabar — alasan yang sama dengan kabar surat.
				(Number.isNaN(t) || t >= batasDonasi)
			);
		})
		.slice(0, MAKS_KABAR);

	for (const d of putusanDonasi) {
		if (d.status === "DIVERIFIKASI") {
			out.push({
				id: `donasi-terima-${d.id_kontribusi}`,
				judul: `Donasi ${rupiahRingkas(d.nominal)} sudah diterima`,
				detail: "Terima kasih — uangnya sudah dicocokkan pengurus.",
				href: "/donasi-saya",
				nada: "baik",
			});
		} else {
			out.push({
				id: `donasi-tolak-${d.id_kontribusi}`,
				judul: `Donasi ${rupiahRingkas(d.nominal)} ditolak pengurus`,
				detail: d.catatan_pengurus || "Pengurus tidak menuliskan alasannya.",
				href: "/donasi-saya",
				nada: "tolak",
			});
		}
	}

	return out;
}

/**
 * "Rp50.023" untuk judul notifikasi. Tanpa desimal dan tanpa Intl penuh: ini
 * cuma pengingat, angkanya lengkap ada di halaman riwayat donasi.
 */
function rupiahRingkas(nominal: string): string {
	const n = Number(nominal);
	return `Rp${(Number.isFinite(n) ? n : 0).toLocaleString("id-ID")}`;
}

/**
 * Ambil notifikasi untuk satu pengguna.
 *
 * Kewenangan menentukan apa yang DIHITUNG, bukan apa yang disembunyikan di UI:
 * bukan-pengurus tidak pernah memicu query antrean, jadi angkanya tidak bocor
 * lewat cara apa pun.
 *
 * Setiap hitungan `catch` ke nilai kosong: dashboard yang tetap terbuka dengan
 * notifikasi kurang lengkap lebih baik daripada halaman gagal total karena satu
 * tab Sheets bermasalah.
 */
/**
 * Akun pending yang berhak dihitung untuk satu RT.
 *
 * Pengurus RT hanya boleh melihat antrean RT-nya sendiri; superadmin (idRt
 * null) melihat semua. Tanpa filter ini, RT 01 melihat notifikasi "1 warga
 * menunggu persetujuan" milik pendaftar RT 02 (laporan 12 Sep).
 */
export function pendingUntukRt(u: User, idRt?: string | null): boolean {
	return u.status === "pending" && (!idRt || u.idRt === idRt);
}

export async function ambilNotifikasi(opts: {
	email?: string | null;
	/**
	 * Pengurus EFEKTIF — `pengurus && status === "aktif"` (lihat
	 * `lib/auth/roles.pengurusEfektif`). Sengaja bukan `isPengurus` mentah:
	 * pendaftar ber-role ketua yang belum disetujui tidak boleh dihitungkan
	 * antrean surat/aduan RT-nya.
	 */
	pengurus: boolean;
	bisaApprove: boolean;
	/** RT yang antreannya boleh dihitung. null/undefined = semua RT. */
	idRt?: string | null;
}): Promise<Notifikasi[]> {
	const milikRt = (u: User) => pendingUntukRt(u, opts.idRt);
	const [suratMenunggu, aduanBaru, pendaftarPending, suratSaya, donasiSaya] =
		await Promise.all([
			opts.pengurus ? countSuratMenunggu().catch(() => 0) : 0,
			opts.pengurus ? countAduanBaru().catch(() => 0) : 0,
			opts.bisaApprove
				? listUsers()
						.then((u) => u.filter(milikRt).length)
						.catch(() => 0)
				: 0,
			opts.email ? listSuratMilik(opts.email).catch(() => []) : [],
			opts.email
				? listKontribusiSaya(opts.email)
						.then(kolomDonasiSaya)
						.catch(() => [])
				: [],
		]);

	return susunNotifikasi({
		suratMenunggu,
		aduanBaru,
		pendaftarPending,
		suratSaya,
		donasiSaya,
	});
}
