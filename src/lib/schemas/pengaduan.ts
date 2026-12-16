import { z } from "zod";

/**
 * Pengaduan (aduan warga) — PRD Dokumen & Pengaduan v1.0 §5.
 *
 * Opsi A: beridentitas (nama + HP wajib) dan TIDAK pernah tampil publik.
 * Warga melapor tanpa akun; status dilacak lewat nomor tiket.
 */

/** §5.2 — kategori diturunkan dari kanal aduan nyata tingkat RT/RW. */
export const KATEGORI_ADUAN = [
	"Sampah & Kebersihan",
	"Jalan & Drainase",
	"Penerangan Jalan",
	"Air & Sanitasi",
	"Keamanan & Ketertiban",
	"Fasilitas Umum",
	"Kependudukan & Administrasi",
	"Lainnya",
] as const;

/** Urgensi dipilih warga; pengurus boleh menaikkan/menurunkan saat triase. */
export const URGENSI_ADUAN = ["Rendah", "Sedang", "Tinggi"] as const;

/**
 * §5.3 lifecycle. Disimpan verbatim di kolom `status_aduan`.
 * DITOLAK dipakai untuk aduan di luar wewenang RT (mis. urusan pribadi),
 * bukan sebagai penghakiman — wajib disertai catatan pengurus.
 */
export const STATUS_ADUAN = {
	BARU: "BARU",
	DIPROSES: "DIPROSES",
	SELESAI: "SELESAI",
	DITOLAK: "DITOLAK",
} as const;

export type StatusAduan = (typeof STATUS_ADUAN)[keyof typeof STATUS_ADUAN];

/** Transisi sah. Aduan selesai/ditolak = terminal (tidak bisa dibuka lagi). */
const TRANSISI: Record<string, StatusAduan[]> = {
	[STATUS_ADUAN.BARU]: [
		STATUS_ADUAN.DIPROSES,
		STATUS_ADUAN.SELESAI,
		STATUS_ADUAN.DITOLAK,
	],
	[STATUS_ADUAN.DIPROSES]: [STATUS_ADUAN.SELESAI, STATUS_ADUAN.DITOLAK],
	[STATUS_ADUAN.SELESAI]: [],
	[STATUS_ADUAN.DITOLAK]: [],
};

export function canTransitionAduan(from: string, to: StatusAduan): boolean {
	return (TRANSISI[from] ?? []).includes(to);
}

/**
 * No HP Indonesia. Sengaja longgar (08xx / +628xx / 628xx, 9-15 digit):
 * memaksa satu format tunggal hanya menghasilkan warga gagal kirim aduan.
 * Normalisasi ke 08xx dilakukan di `normalizeHp`.
 */
const noHp = z
	.string()
	.trim()
	.regex(/^(\+?62|0)8\d{7,13}$/, "No. HP tidak valid (contoh: 081234567890)");

export function normalizeHp(v: string): string {
	const d = v.trim().replace(/[\s-]/g, "");
	if (d.startsWith("+62")) return `0${d.slice(3)}`;
	if (d.startsWith("62")) return `0${d.slice(2)}`;
	return d;
}

/**
 * No HP Indonesia — SATU sumber untuk semua form (pengaduan, KK, daftar akun,
 * klaim warga). Sebelumnya regex ini disalin-tempel di tiga berkas.
 *
 * Ketat soal isi (format 08xx/+628xx/628xx) tapi longgar soal GAYA menulis:
 * spasi dan strip dibuang dulu lewat `normalizeHp`, jadi "0812-3456-7890" dan
 * "+62 812 3456 7890" diterima sementara "abcdefghij" ditolak.
 *
 * `opsional = true` -> kosong boleh.
 */
export const noHpField = (opsional: boolean) => {
	const base = z
		.string()
		.trim()
		.transform((v) => normalizeHp(v))
		.refine(
			(v) => v === "" || /^(\+?62|0)8\d{7,13}$/.test(v),
			"No. HP tidak valid (contoh: 081234567890)",
		);
	return opsional ? base : base.refine((v) => v !== "", "Isi No. HP");
};

export const pengaduanCreateSchema = z.object({
	nama_pelapor: z.string().trim().min(3, "Nama minimal 3 huruf"),
	no_hp_pelapor: noHp,
	kategori: z.enum(KATEGORI_ADUAN),
	urgensi: z.enum(URGENSI_ADUAN).default("Sedang"),
	lokasi: z.string().trim().min(3, "Lokasi wajib diisi"),
	// 20 char minimum: "jalan rusak" tanpa konteks tidak bisa ditindak.
	isi_aduan: z
		.string()
		.trim()
		.min(20, "Ceritakan lebih detail (minimal 20 huruf)")
		.max(2000, "Maksimal 2000 huruf"),
	consent_pdp: z.literal(true, {
		message: "Persetujuan wajib dicentang",
	}),
});

export type PengaduanCreateInput = z.infer<typeof pengaduanCreateSchema>;
export type PengaduanCreateForm = z.input<typeof pengaduanCreateSchema>;

/** Pengurus mengubah status; catatan wajib untuk SELESAI dan DITOLAK. */
export const pengaduanUpdateSchema = z
	.object({
		status_aduan: z.enum([
			STATUS_ADUAN.DIPROSES,
			STATUS_ADUAN.SELESAI,
			STATUS_ADUAN.DITOLAK,
		]),
		urgensi: z.enum(URGENSI_ADUAN).optional(),
		catatan_pengurus: z.string().trim().max(1000).optional().default(""),
	})
	.refine(
		(d) =>
			(d.status_aduan !== STATUS_ADUAN.SELESAI &&
				d.status_aduan !== STATUS_ADUAN.DITOLAK) ||
			(d.catatan_pengurus ?? "") !== "",
		{
			message: "Catatan wajib diisi saat menyelesaikan atau menolak aduan",
			path: ["catatan_pengurus"],
		},
	);

export type PengaduanUpdateInput = z.infer<typeof pengaduanUpdateSchema>;
