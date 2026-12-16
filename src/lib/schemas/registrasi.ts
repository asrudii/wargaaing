import { z } from "zod";
import { noHpField } from "./pengaduan";

/**
 * Registrasi akun warga (revisi PRD §4/§6.3).
 *
 * Alur surat sekarang TERTUTUP: warga harus punya akun yang disetujui Ketua RT
 * sebelum bisa mengajukan surat. Konsekuensinya identitas pemohon tidak lagi
 * diketik per permohonan — sudah terikat ke akun sejak approval.
 */

/**
 * Sama seperti versi sebelumnya yang mewajibkan 16 digit, tapi boleh KOSONG.
 *
 * Dipakai KK/NIK: warga sering belum memegang kartunya saat mendaftar, dan
 * memaksa 16 digit di situ membuat orang berhenti di tengah jalan. Kalau diisi,
 * isinya tetap harus 16 digit — longgar bukan berarti tanpa aturan.
 */
const digits16Opsional = (label: string) =>
	z
		.string()
		.trim()
		.refine(
			(s) => s === "" || /^\d{16}$/.test(s),
			`${label} harus 16 digit angka (boleh dikosongkan)`,
		);

/**
 * Yang diisi warga setelah login pertama (masih `pending`).
 *
 * `nama` tetap diminta walau sudah ada di data KK: dipakai sebagai pembanding
 * saat Ketua meninjau. Kalau nama yang diklaim berbeda dari nama di NIK
 * tersebut, itu sinyal orang lain memakai NIK yang bukan miliknya.
 *
 * HANYA `id_rt` + `nama` yang wajib. Ketiganya yang lain opsional, sesuai
 * permintaan: memaksa KK/NIK/HP di pintu masuk menahan warga yang datanya
 * belum lengkap, padahal pengurus tetap bisa menilai dari nama + RT.
 */
export const klaimWargaSchema = z.object({
	id_rt: z.string().trim().min(1, "Pilih RT kamu"),
	no_kk: digits16Opsional("No. KK"),
	nik: digits16Opsional("NIK"),
	nama: z
		.string()
		.trim()
		.min(3, "Tulis nama lengkap sesuai KTP")
		.max(100, "Maksimal 100 huruf"),
	// Opsional, tapi kalau diisi harus nomor HP Indonesia yang sah.
	no_hp: noHpField(true),
});

export type KlaimWargaInput = z.infer<typeof klaimWargaSchema>;

/** Keputusan Ketua RT atas satu registrasi. */
export const keputusanRegistrasiSchema = z
	.object({
		email: z.string().email(),
		keputusan: z.enum(["aktif", "ditolak"]),
		catatan: z.string().trim().max(300).optional().default(""),
	})
	.refine((d) => d.keputusan === "aktif" || d.catatan !== "", {
		message: "Alasan wajib diisi saat menolak registrasi",
		path: ["catatan"],
	});

export type KeputusanRegistrasiInput = z.infer<
	typeof keputusanRegistrasiSchema
>;
