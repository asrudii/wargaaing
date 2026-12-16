import { z } from "zod";

/**
 * Surat pengantar RT — PRD Dokumen & Pengaduan v1.0 §4.
 *
 * Opsi C: permohonan warga WAJIB disetujui pengurus sebelum bisa dicetak.
 * Tanda tangan basah + cap tetap gerbang keabsahan (§3.5, PP 71/2019 Pasal 60
 * — approval digital di sini bukan TTE tersertifikasi).
 */

/**
 * §4.2 — 4 jenis untuk rilis pertama. Semua datanya sudah ada di basis data
 * warga, jadi warga tidak mengisi ulang identitas apa pun.
 */
export const JENIS_SURAT = {
	DOMISILI: "Surat Keterangan Domisili",
	PENGANTAR_UMUM: "Surat Pengantar Umum",
	SKTM: "Surat Keterangan Tidak Mampu (Pengantar)",
	SKCK: "Surat Pengantar SKCK",
} as const;

export type JenisSurat = (typeof JENIS_SURAT)[keyof typeof JENIS_SURAT];

export const JENIS_SURAT_LIST = Object.values(JENIS_SURAT) as JenisSurat[];

/** Keperluan default per jenis — mengurangi kolom kosong yang bikin warga bingung. */
export const KEPERLUAN_HINT: Record<string, string> = {
	[JENIS_SURAT.DOMISILI]: "Contoh: syarat pembukaan rekening bank",
	[JENIS_SURAT.PENGANTAR_UMUM]: "Contoh: pengantar ke kelurahan untuk urus KTP",
	[JENIS_SURAT.SKTM]: "Contoh: pengajuan keringanan biaya sekolah anak",
	[JENIS_SURAT.SKCK]: "Contoh: syarat melamar kerja",
};

/**
 * §4.3 lifecycle. Disimpan verbatim di kolom `status_surat`.
 * DIBATALKAN dipakai kalau surat sudah terbit tapi ternyata salah/disalahgunakan
 * — halaman verifikasi publik akan menunjukkannya (§4.5).
 */
export const STATUS_SURAT = {
	MENUNGGU: "MENUNGGU",
	DISETUJUI: "DISETUJUI",
	DITOLAK: "DITOLAK",
	DIBATALKAN: "DIBATALKAN",
} as const;

export type StatusSurat = (typeof STATUS_SURAT)[keyof typeof STATUS_SURAT];

/** Transisi sah. DITOLAK terminal; DISETUJUI masih bisa DIBATALKAN. */
const TRANSISI: Record<string, StatusSurat[]> = {
	[STATUS_SURAT.MENUNGGU]: [STATUS_SURAT.DISETUJUI, STATUS_SURAT.DITOLAK],
	[STATUS_SURAT.DISETUJUI]: [STATUS_SURAT.DIBATALKAN],
	[STATUS_SURAT.DITOLAK]: [],
	[STATUS_SURAT.DIBATALKAN]: [],
};

export function canTransitionSurat(from: string, to: StatusSurat): boolean {
	return (TRANSISI[from] ?? []).includes(to);
}

/**
 * Permohonan warga yang SUDAH LOGIN.
 *
 * Identitas tidak ada di sini sama sekali: server mengambilnya dari akun
 * (`id_keluarga_terkait` + NIK yang disetujui Ketua RT saat approval
 * registrasi). Sebelumnya warga mengetik No. KK + NIK dan siapa pun yang tahu
 * kedua angka itu bisa memesan surat atas nama orang lain — celah itu ditutup
 * dengan mengunci alur di balik akun.
 */
export const suratCreateSchema = z.object({
	jenis_surat: z.enum(JENIS_SURAT_LIST as [string, ...string[]]),
	keperluan: z
		.string()
		.trim()
		.min(5, "Tuliskan keperluannya (minimal 5 huruf)")
		.max(300, "Maksimal 300 huruf"),
	no_hp: z
		.string()
		.trim()
		.regex(/^(\+?62|0)8\d{7,13}$/, "No. HP tidak valid (contoh: 081234567890)"),
	pernyataan_benar: z.literal(true, {
		message: "Pernyataan kebenaran data wajib dicentang",
	}),
});

export type SuratCreateInput = z.infer<typeof suratCreateSchema>;
export type SuratCreateForm = z.input<typeof suratCreateSchema>;

/** Pengurus menyetujui / menolak / membatalkan. Alasan wajib untuk yang negatif. */
export const suratDecisionSchema = z
	.object({
		status_surat: z.enum([
			STATUS_SURAT.DISETUJUI,
			STATUS_SURAT.DITOLAK,
			STATUS_SURAT.DIBATALKAN,
		]),
		catatan_pengurus: z.string().trim().max(500).optional().default(""),
	})
	.refine(
		(d) =>
			d.status_surat === STATUS_SURAT.DISETUJUI ||
			(d.catatan_pengurus ?? "") !== "",
		{
			message: "Alasan wajib diisi saat menolak atau membatalkan surat",
			path: ["catatan_pengurus"],
		},
	);

export type SuratDecisionInput = z.infer<typeof suratDecisionSchema>;
