import { z } from "zod";
import { batasTanggalLahir, keTanggal } from "@/lib/services/tanggal";
import { normalizeHp } from "./pengaduan";

/**
 * KK (keluarga) + anggota (warga) create schema. §6.1/§6.2.
 * One schema, shared by client form and server handler — contract can't drift.
 */

const nik = z.string().regex(/^\d{16}$/, "NIK harus 16 digit angka");
const noKk = z.string().regex(/^\d{16}$/, "No. KK harus 16 digit angka");

/**
 * Batas panjang field teks bebas. Tanpa ini, satu warga bisa mengirim paragraf
 * 50.000 karakter dan menggandakan ukuran sheet (satu-satunya storage).
 * Angka dipilih longgar — nama/alamat terpanjang di Indonesia masih di bawah ini.
 */
export const MAKS_NAMA = 100;
export const MAKS_ALAMAT = 300;
export const MAKS_TEMPAT = 100;
export const MAKS_NO_DOKUMEN = 32;

const nama = (label: string) =>
	z
		.string()
		.trim()
		.min(1, `${label} wajib diisi`)
		.max(MAKS_NAMA, `Maksimal ${MAKS_NAMA} huruf`);
const alamat = z
	.string()
	.trim()
	.min(1, "Alamat wajib diisi")
	.max(MAKS_ALAMAT, `Maksimal ${MAKS_ALAMAT} huruf`);

/**
 * No. HP/telepon opsional: kosong boleh; kalau diisi harus format 08xx/
 * +62xx (10–16 digit). Dibersihkan dari spasi/strip dulu via normalizeHp
 * supaya "0812-3456-7890" dan "+62 812…" tidak ditolak.
 */
const noHpOpsional = z
	.string()
	.transform((v) => normalizeHp(v))
	.refine(
		(v) => v === "" || /^(\+?62|0)8\d{7,13}$/.test(v),
		"No. HP tidak valid (contoh: 081234567890)",
	);

export const HUBUNGAN = [
	"Kepala Keluarga",
	"Suami",
	"Istri",
	"Anak",
	"Menantu",
	"Cucu",
	"Orangtua",
	"Mertua",
	"Famili Lain",
	"Pembantu",
	"Lainnya",
] as const;

export const AGAMA = [
	"Islam",
	"Kristen",
	"Katolik",
	"Hindu",
	"Buddha",
	"Konghucu",
	"Kepercayaan",
] as const;

export const STATUS_KAWIN = [
	"Belum Kawin",
	"Kawin Tercatat",
	"Kawin Belum Tercatat",
	"Cerai Hidup",
	"Cerai Mati",
] as const;

export const STATUS_RUMAH = [
	"Milik Sendiri",
	"Kontrak",
	"Sewa",
	"Menumpang",
	"Rumah Dinas",
	"Lainnya",
] as const;

/** §6.2 — 9 official Dukcapil education levels. */
export const PENDIDIKAN = [
	"Tidak/Belum Sekolah",
	"Belum Tamat SD/Sederajat",
	"Tamat SD/Sederajat",
	"SLTP/Sederajat",
	"SLTA/Sederajat",
	"Diploma I/II",
	"Akademi/Diploma III/S. Muda",
	"Diploma IV/Strata I",
	"Strata II",
	"Strata III",
] as const;

export const GOLONGAN_DARAH = [
	"A",
	"B",
	"AB",
	"O",
	"A+",
	"A-",
	"B+",
	"B-",
	"AB+",
	"AB-",
	"O+",
	"O-",
	"Tidak Tahu",
] as const;

/**
 * Presentation grouping for the blood-type picker. A flat list puts "O" four
 * items away from "O+", which reads as a duplicate to anyone unsure whether
 * their KK records the rhesus factor. Same values as GOLONGAN_DARAH — stored
 * data is unchanged, only the dropdown's shape.
 */
export const GOLONGAN_DARAH_GROUPS = {
	tanpaRhesus: ["A", "B", "AB", "O"],
	denganRhesus: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
} as const;

export const KEWARGANEGARAAN = ["WNI", "WNA"] as const;

/** Canonical gender pair — single source for every enum + select. */
export const JENIS_KELAMIN = ["Laki-laki", "Perempuan"] as const;

/**
 * Tanggal lahir: YYYY-MM-DD, tidak boleh di masa depan, tidak sebelum 1900.
 *
 * Dibuat sekali di sini agar form dashboard dan form publik memakai aturan
 * yang sama. Sebelumnya hanya formatnya yang dicek, sehingga pengguna bisa
 * memasukkan tanggal lahir di masa depan (laporan 12 Sep).
 */
export const tanggalLahir = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
	.refine((d) => keTanggal(d) !== null, "Tanggal tidak valid")
	.refine((d) => {
		const t = keTanggal(d);
		return t !== null && t <= batasTanggalLahir().batasAtas;
	}, "Tanggal lahir tidak boleh di masa depan")
	.refine((d) => {
		const t = keTanggal(d);
		return t !== null && t >= batasTanggalLahir().batasBawah;
	}, "Tanggal lahir tidak wajar (sebelum 1900)");

export const anggotaSchema = z
	.object({
		nik,
		nama_lengkap: nama("Nama"),
		jenis_kelamin: z.enum(JENIS_KELAMIN),
		tempat_lahir: nama("Tempat lahir"),
		tanggal_lahir: tanggalLahir,
		agama: z.enum(AGAMA),
		pendidikan_terakhir: z.enum(PENDIDIKAN),
		// ponytail: free string, not the full ~90-value Dukcapil enum (§6.2).
		// add strict enum when a canonical list + typeahead is wired in.
		jenis_pekerjaan: nama("Pekerjaan"),
		golongan_darah: z.enum(GOLONGAN_DARAH).optional().default("Tidak Tahu"),
		status_perkawinan: z.enum(STATUS_KAWIN),
		status_hubungan_dalam_keluarga: z.enum(HUBUNGAN),
		kewarganegaraan: z.enum(KEWARGANEGARAAN).default("WNI"),
		no_paspor: z.string().trim().max(MAKS_NO_DOKUMEN).optional().default(""),
		no_kitas_kitap: z
			.string()
			.trim()
			.max(MAKS_NO_DOKUMEN)
			.optional()
			.default(""),
		nama_ayah: nama("Nama ayah"),
		nama_ibu: nama("Nama ibu"),
		no_telepon: noHpOpsional.optional().default(""),
	})
	// WNA must carry at least one immigration document (§6.2).
	.refine(
		(a) =>
			a.kewarganegaraan !== "WNA" ||
			(a.no_paspor?.trim() ?? "") !== "" ||
			(a.no_kitas_kitap?.trim() ?? "") !== "",
		{
			message: "WNA wajib mengisi No. Paspor atau No. KITAS/KITAP",
			path: ["no_paspor"],
		},
	);

export const keluargaCreateSchema = z
	.object({
		no_kk: noKk,
		alamat,
		blok_gang: z.string().optional().default(""),
		status_kepemilikan_rumah: z.enum(STATUS_RUMAH),
		no_telepon_kk: noHpOpsional.optional().default(""),
		email_kk: z.string().email().optional().or(z.literal("")).default(""),
		consent_pdp: z.literal(true, {
			message: "Persetujuan PDP wajib dicentang",
		}),
		anggota: z.array(anggotaSchema).min(1, "Minimal satu anggota keluarga"),
	})
	.refine(
		(d) =>
			d.anggota.filter(
				(a) => a.status_hubungan_dalam_keluarga === "Kepala Keluarga",
			).length === 1,
		{ message: "Harus ada tepat satu Kepala Keluarga", path: ["anggota"] },
	);

export type AnggotaInput = z.infer<typeof anggotaSchema>;
export type KeluargaCreateInput = z.infer<typeof keluargaCreateSchema>;
/** Form-side type (before Zod applies defaults). */
export type KeluargaCreateForm = z.input<typeof keluargaCreateSchema>;

/**
 * KK edit schema (§6.1 editable fields only). Identity columns (no_kk, nik,
 * kepala) are NOT editable here — those change via member/status flows.
 * All fields optional: a PATCH sends only what changed.
 */
export const keluargaUpdateSchema = z
	.object({
		alamat,
		blok_gang: z.string(),
		status_kepemilikan_rumah: z.enum(STATUS_RUMAH),
		no_telepon_kk: z.string(),
		email_kk: z.string().email().or(z.literal("")),
	})
	.partial();

export type KeluargaUpdateInput = z.infer<typeof keluargaUpdateSchema>;

/**
 * Warga edit schema (§6.2 editable fields). Identity (nik, id_keluarga,
 * no_kk) not editable here. All optional — PATCH sends only what changed.
 */
export const wargaUpdateSchema = z
	.object({
		nama_lengkap: nama("Nama"),
		jenis_kelamin: z.enum(JENIS_KELAMIN),
		tempat_lahir: nama("Tempat lahir"),
		tanggal_lahir: tanggalLahir,
		agama: z.enum(AGAMA),
		pendidikan_terakhir: z.enum(PENDIDIKAN),
		jenis_pekerjaan: nama("Pekerjaan"),
		golongan_darah: z.enum(GOLONGAN_DARAH),
		status_perkawinan: z.enum(STATUS_KAWIN),
		status_hubungan_dalam_keluarga: z.enum(HUBUNGAN),
		kewarganegaraan: z.enum(KEWARGANEGARAAN),
		no_paspor: z.string(),
		no_kitas_kitap: z.string(),
		nama_ayah: nama("Nama ayah"),
		nama_ibu: nama("Nama ibu"),
		no_telepon: noHpOpsional,
	})
	.partial();

export type WargaUpdateInput = z.infer<typeof wargaUpdateSchema>;

/**
 * Flow D lifecycle (§7.5): Pindah/Meninggal. Date required (not future);
 * keterangan optional (e.g. "Pindah ke RT 05 Kel. Sukamaju").
 */
export const statusTinggalSchema = z.object({
	status_tinggal: z.enum(["Pindah", "Meninggal"]),
	tanggal_status_tinggal: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
		.refine((d) => new Date(d) <= new Date(), {
			message: "Tanggal tidak boleh di masa depan",
		}),
	keterangan_status: z.string().optional(),
});

export type StatusTinggalInput = z.infer<typeof statusTinggalSchema>;
