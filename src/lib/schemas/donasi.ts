import { z } from "zod";

/**
 * Donasi Per Event (PRD-eRTe-Donasi-Per-Event-v1.0).
 *
 * Dua entitas, sengaja DIPISAH:
 *  - `donasi`            — kegiatan (judul, target, tenggat). Boleh diubah.
 *  - `donasi_kontribusi` — uang. APPEND-ONLY, koreksi lewat baris balik.
 *
 * Mencampur keduanya dalam satu tab berarti salah satu sifat hilang (§9.2).
 * Tab `kas` SENGAJA tidak disentuh: menambah kolom ke tab yang sudah hidup akan
 * gagal senyap (lihat catatan di services/donasi.ts).
 */

export const STATUS_DONASI = ["DIBUKA", "DITUTUP"] as const;
export type StatusDonasi = (typeof STATUS_DONASI)[number];

export const STATUS_KONTRIBUSI = [
	"MENUNGGU",
	"DIVERIFIKASI",
	"DITOLAK",
] as const;
export type StatusKontribusi = (typeof STATUS_KONTRIBUSI)[number];

/**
 * Metode pembayaran MANUAL — dipilih warga, bukan hasil integrasi gateway
 * (Midtrans/Xendit/QRIS NON-GOAL, §3: biar tidak butuh izin PJP dari BI).
 * Dipakai pengurus sebagai petunjuk pertama saat mencocokkan mutasi rekening:
 * "Tunai" tidak akan pernah muncul di mutasi bank.
 *
 * Nilai disimpan mentah di sheet (gaya sama dengan KATEGORI_KAS); label yang
 * dibaca manusia ada di LABEL_METODE supaya UI tidak mengarang sendiri.
 */
export const METODE_PEMBAYARAN = [
	"TRANSFER_BANK",
	"TUNAI",
	"EWALLET",
	"QRIS_STATIS",
] as const;
export type MetodePembayaran = (typeof METODE_PEMBAYARAN)[number];

export const LABEL_METODE: Record<MetodePembayaran, string> = {
	TRANSFER_BANK: "Transfer bank",
	TUNAI: "Tunai",
	EWALLET: "E-wallet",
	QRIS_STATIS: "QRIS statis RT",
};

/**
 * QRIS STATIS = gambar QR milik RT sendiri, ditempel/dibagikan pengurus. Dana
 * masuk ke rekening/e-wallet RT seperti transfer biasa dan tetap dicocokkan
 * MANUAL — ini BUKAN integrasi gateway (Midtrans/Xendit/QRIS-API tetap non-goal
 * §3, biar tidak butuh izin PJP dari BI).
 */
export const METODE_MUTASI: MetodePembayaran[] = [
	"TRANSFER_BANK",
	"EWALLET",
	"QRIS_STATIS",
];

/**
 * Kode unik nominal: 3 digit yang DITAMBAHKAN ke nominal dasar, supaya tiap
 * klaim yang menunggu verifikasi punya JUMLAH yang berbeda (50.000 → 50.023).
 * Pengurus jadi bisa mencocokkan nominal persis di mutasi rekening, bukan
 * menebak dari nama atau waktu transfer.
 *
 * Hanya untuk uang yang masuk lewat mutasi. TUNAI diserahkan langsung ke
 * pengurus: tidak ada mutasi untuk dicocokkan, dan menagih "Rp50.023" tunai
 * cuma membingungkan.
 */
export function pakaiKodeUnik(metode: MetodePembayaran): boolean {
	return METODE_MUTASI.includes(metode);
}

/** Kode unik SELALU 3 digit, tanpa nol di depan: 100–999. */
export const KODE_UNIK_MIN = 100;
export const KODE_UNIK_MAKS = 999;

/**
 * Mesin transisi KECIL, khusus kontribusi donasi.
 *
 * Sengaja TIDAK memakai `canTransition` dari services/status.ts: mesin itu milik
 * dokumen keluarga (DRAFT → MENUNGGU → {TERVERIFIKASI, PERBAIKAN}) dan membawa
 * alur "minta perbaikan" yang tidak ada artinya untuk uang. Memaksa satu mesin
 * untuk dua alur membuat keduanya sulit diubah (§9.6).
 *
 * Hanya MENUNGGU yang boleh berpindah. Baris yang sudah diverifikasi/ditolak
 * TIDAK bisa dipindah — salah verifikasi dikoreksi lewat storno (§6.7).
 */
export function bolehUbahStatusKontribusi(dari: string, ke: string): boolean {
	if (dari !== "MENUNGGU") return false;
	return ke === "DIVERIFIKASI" || ke === "DITOLAK";
}

export const MAKS_JUDUL = 80;
export const MAKS_DESKRIPSI = 500;
export const MAKS_BANK = 60;
export const MAKS_NOMOR_TUJUAN = 40;
export const MAKS_KONTAK = 100;
export const MAKS_NAMA_PEMBERI = 100;
export const MAKS_CATATAN = 200;

/** Rupiah bulat > 0, batas sama dengan kas. */
const nominal = z
	.number()
	.int("Nominal harus bilangan bulat")
	.positive("Nominal harus lebih dari 0")
	.max(1_000_000_000, "Nominal terlalu besar");

const tanggal = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus format YYYY-MM-DD");

/**
 * Dua helper terpisah, bukan satu dengan parameter boolean: `teks(n, false)`
 * membuat TypeScript menyimpulkan `string | undefined` untuk SEMUA pemakaian,
 * sehingga field wajib pun ikut bertipe opsional dan lolos ke lapisan tulis.
 */
const wajib = (maks: number) =>
	z
		.string()
		.trim()
		.min(1, "Wajib diisi")
		.max(maks, `Maksimal ${maks} karakter`);

const opsional = (maks: number) =>
	z.string().trim().max(maks, `Maksimal ${maks} karakter`).optional();

export const donasiCreateSchema = z.object({
	judul: wajib(MAKS_JUDUL),
	deskripsi: opsional(MAKS_DESKRIPSI),
	target: nominal,
	tenggat: z.union([tanggal, z.literal("")]).optional(),
	/**
	 * WAJIB (Udi 2026-09-24). Dulu opsional, dan akibatnya layar konfirmasi
	 * warga menampilkan nominal unik yang harus ditransfer TANPA menyebut
	 * transfer ke mana — donasi yang tak mungkin diselesaikan.
	 *
	 * Sejak 25 Sep 2026 dipecah jadi DUA kolom (bank + nomor). Alasannya
	 * operasional: warga menyalin/mengetik ulang nomor rekening di aplikasi
	 * bank, dan satu kolom gabungan "Mandiri 10249081209" membuat nomornya
	 * ikut tercampur nama bank — salah baca jadi gampang, dan tombol salin
	 * tidak bisa menyalin angkanya saja. Dipisah di SUMBER-nya (form pengurus)
	 * supaya modal warga tinggal menampilkan, tidak perlu menebak-nebak
	 * memisahkan string.
	 */
	bank_tujuan: wajib(MAKS_BANK),
	nomor_tujuan: wajib(MAKS_NOMOR_TUJUAN),
	kontak_penanggung_jawab: opsional(MAKS_KONTAK),
});

export type DonasiCreateInput = z.infer<typeof donasiCreateSchema>;

/** PATCH: semua opsional, tapi kosong bukanlah patch. */
export const donasiUpdateSchema = z
	.object({
		judul: wajib(MAKS_JUDUL).optional(),
		deskripsi: opsional(MAKS_DESKRIPSI),
		target: nominal.optional(),
		tenggat: z.union([tanggal, z.literal("")]).optional(),
		// Boleh tidak dikirim (PATCH parsial), tapi TIDAK boleh dikosongkan:
		// donasi lama yang rekeningnya kosong justru harus diisi lewat sini.
		// Dua field ini terpisah sejak 25 Sep 2026 (lihat donasiCreateSchema);
		// pengurus boleh mengirim salah satu saja saat memperbaiki donasi lama.
		bank_tujuan: wajib(MAKS_BANK).optional(),
		nomor_tujuan: wajib(MAKS_NOMOR_TUJUAN).optional(),
		kontak_penanggung_jawab: opsional(MAKS_KONTAK),
		/** Pengurus membuka/menutup donasi (§6.1). */
		status: z.enum(STATUS_DONASI).optional(),
		/** Optimistic lock (§9.2) — nilai `diperbarui_pada` yang dilihat klien. */
		diperbarui_pada: z.string().optional(),
	})
	.refine((v) => Object.keys(v).some((k) => k !== "diperbarui_pada"), {
		message: "Tidak ada perubahan yang dikirim",
	});

export type DonasiUpdateInput = z.infer<typeof donasiUpdateSchema>;

export const kontribusiCreateSchema = z.object({
	tanggal: tanggal,
	nominal,
	/**
	 * WAJIB dipilih warga. Tanpa ini pengurus mencocokkan mutasi rekening
	 * dengan tebakan — dan donasi tunai tidak akan pernah ketemu di mutasi.
	 */
	metode_pembayaran: z.enum(METODE_PEMBAYARAN),
	nama_pemberi: opsional(MAKS_NAMA_PEMBERI),
	tampilkan_nama: z.boolean().default(true),
	catatan_pemberi: opsional(MAKS_CATATAN),
});

export type KontribusiCreateInput = z.infer<typeof kontribusiCreateSchema>;

/**
 * Aksi pengurus atas satu kontribusi. Digabung satu schema supaya route-nya
 * cukup satu berkas, dan supaya `catatan_pengurus` WAJIB saat menolak —
 * penolakan tanpa alasan membuat warga tidak tahu kenapa uangnya tidak masuk.
 */
export const kontribusiAksiSchema = z.discriminatedUnion("aksi", [
	z.object({ aksi: z.literal("verifikasi") }),
	z.object({
		aksi: z.literal("tolak"),
		catatan_pengurus: z
			.string()
			.trim()
			.min(1, "Alasan penolakan wajib diisi")
			.max(MAKS_CATATAN, `Maksimal ${MAKS_CATATAN} karakter`),
	}),
	z.object({
		aksi: z.literal("storno"),
		catatan_pengurus: z
			.string()
			.trim()
			.max(MAKS_CATATAN, `Maksimal ${MAKS_CATATAN} karakter`)
			.optional(),
	}),
]);

export type KontribusiAksi = z.infer<typeof kontribusiAksiSchema>;

/**
 * Kolom kontribusi yang boleh dilihat warga — DAFTAR PUTIH, bukan daftar hitam.
 * Kolom baru di tab TIDAK otomatis bocor ke warga; harus didaftarkan dengan
 * sadar (pola sama dengan `KOLOM_PUBLIK` di services/kas.ts).
 *
 * `dibuat_oleh` sengaja TIDAK ada di sini: anonim berarti tidak ditampilkan,
 * dan email pemberi adalah data pribadi yang tak perlu diketahui warga lain.
 *
 * `metode_pembayaran` MASUK daftar ini: warga berhak tahu uang masuk lewat
 * transfer atau tunai, dan itu bukan data pribadi.
 *
 * `kode_unik`/`nominal_transfer` juga masuk: itu yang harus warga TRANSFER, dan
 * warga lain yang melihat nominal +23 tidak boleh menyimpulkan apa pun dari
 * angka dasar saja. `dibuat_oleh` tetap tidak ada — kepemilikan baris dijawab
 * `donasiMilikSaya`, bukan dengan membocorkan email ke semua orang.
 *
 * `_catatan_koreksi` masuk: alasan pengurus mengoreksi baris (diambil dari baris
 * stornonya, yang TIDAK ditampilkan ke warga). Tanpa ini warga melihat
 * nominalnya dicoret tanpa tahu kenapa.
 *
 * `diverifikasi_pada` masuk: itu waktu KEPUTUSAN pengurus, bukan tanggal
 * transfer yang warga ketik di formulir. Kabar "donasi sudah diterima" diukur
 * dari kolom ini; kalau dikur dari `tanggal`, RT yang mencocokkan mutasi
 * terlambat (akhir bulan) tidak pernah mengabarkan apa pun. Isinya cap waktu
 * server, bukan data pribadi.
 */
export const KOLOM_KONTRIBUSI_PUBLIK = [
	"id_kontribusi",
	"id_donasi",
	"tanggal",
	"nominal",
	"kode_unik",
	"nominal_transfer",
	"metode_pembayaran",
	"nama_pemberi",
	"tampilkan_nama",
	"status",
	"catatan_pemberi",
	"catatan_pengurus",
	"diverifikasi_pada",
	"is_storno",
	"_tercoret",
	"_catatan_koreksi",
] as const;

/** "Hamba Allah" untuk kontribusi yang memilih tidak menampilkan nama (§6.6). */
export const NAMA_ANONIM = "Hamba Allah";

/**
 * Status kontribusi → kalimat yang dibaca WARGA (§8.4 anti-jargon: tidak ada
 * "DIVERIFIKASI" di layar warga, dan tidak ada kata "endpoint"/"API").
 *
 * Dipakai layar "Donasi Saya". Notifikasi menulis kalimatnya sendiri karena
 * di sana statusnya sudah jadi berita ("sudah diterima"), bukan lencana — tapi
 * keduanya memakai kata yang sama supaya warga tidak membaca dua nama untuk
 * keadaan yang sama.
 */
export const LABEL_STATUS_SAYA: Record<StatusKontribusi, string> = {
	MENUNGGU: "Menunggu dicek pengurus",
	DIVERIFIKASI: "Sudah diterima",
	DITOLAK: "Ditolak",
};
