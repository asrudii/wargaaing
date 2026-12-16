/**
 * Skema dokumen unggahan pengurus (PRD-eRTe-Dokumen-Unggahan-Pengurus-v1.0).
 *
 * Metadata saja — binernya di penyimpanan objek (Backblaze B2), bukan di Sheets.
 * Sheets hanya menyimpan teks, jadi tab `dokumen` menyimpan `kunci_objek` (path
 * objek), BUKAN URL penuh: URL penyimpanan bisa berubah/kedaluwarsa, dan
 * menyimpan path memaksa
 * akses lewat route ber-guard, bukan link mentah yang bisa disebar.
 *
 * Keputusan Udi 2026-09-20: penyimpanan = Backblaze B2 (10 GB gratis, S3-compatible,
 * tanpa kartu kredit). Cloudflare R2 ditolak karena aktivasi R2 mensyaratkan
 * metode pembayaran. Vercel Blob (1 GB) dan Google Drive (service account kuota
 * 0 — sudah dibuktikan 403 `storageQuotaExceeded`) juga tidak dipakai.
 */

import { z } from "zod";

export const KATEGORI_DOKUMEN = [
	"formulir",
	"pengumuman",
	"surat",
	"lainnya",
] as const;
export type KategoriDokumen = (typeof KATEGORI_DOKUMEN)[number];

/**
 * Siapa yang boleh melihat & mengunduh dokumen.
 *
 * - `publik`   = TERBUKA TANPA AKUN, di halaman `/dokumen` yang bisa dibuka
 *   siapa saja. Inilah yang dimaksud Udi 28 Sep 2026: "udah ada pilihan
 *   ternyata untuk public ... setelah upload as public di /document dia ngga
 *   muncul dipublik". Sebelum ini pilihan itu TIDAK ADA di kode — label
 *   "Warga (termasuk tanpa akun)" hanya menyesatkan, karena halaman
 *   `/dokumen` berada di grup `(app)` (wajib login) dan `GET /api/v1/dokumen`
 *   menolak tanpa sesi dengan 401.
 * - `warga`    = warga yang SUDAH MASUK di RT itu (tetap perlu akun).
 * - `pengurus` = hanya pengurus efektif RT itu.
 *
 * Urutan array ini dipakai form untuk menampilkan pilihan, jadi jangan
 * diacak tanpa alasan.
 */
export const VISIBILITAS_DOKUMEN = ["publik", "warga", "pengurus"] as const;
export type VisibilitasDokumen = (typeof VISIBILITAS_DOKUMEN)[number];

/**
 * Dokumen yang boleh dilihat TANPA AKUN.
 *
 * Dipakai sebagai satu-satunya sumber kebenaran oleh `GET /api/v1/dokumen`
 * (jalur publik) dan oleh penyaring daftar di klien. Kalau aturan ini
 * ditulis ulang di dua tempat, keduanya akan menyimpang — dan itu tepatnya
 * bug yang membuat "upload as public" tak pernah muncul.
 */
export const VISIBILITAS_PUBLIK = "publik" as const;

/**
 * Apakah dokumen ini boleh dilihat TANPA akun?
 *
 * Menerima `string` (bukan hanya `VisibilitasDokumen`) dengan sengaja: nilai
 * di sheet bisa saja baris lama atau salah ketik, dan jawaban yang benar untuk
 * apa pun yang bukan `"publik"` adalah TIDAK — bukan melempar galat di jalur
 * publik yang justru harus tahan banting. Ada tesnya di
 * `dokumen-visibilitas.test.ts`.
 */
export function terlihatTanpaAkun(v: string | null | undefined): boolean {
	return v === VISIBILITAS_PUBLIK;
}

export const MAKS_JUDUL_DOKUMEN = 120;
export const MAKS_DESKRIPSI_DOKUMEN = 500;

/**
 * Batas ukuran per berkas (§7 aturan 2). Cegah kuota penyimpanan habis + fungsi timeout.
 *
 * 2 MB, keputusan Udi 2026-09-23 ("2 mb maksimal dokumen publik"). Angka ini
 * juga harus tetap di bawah batas badan permintaan Vercel Function (4,5 MB):
 * di atas itu Vercel menjawab 413 sendiri SEBELUM route ini jalan, sehingga
 * pesan galat kita tak pernah sampai ke pengurus.
 */
export const MAKS_UKURAN_BERKAS = 2 * 1024 * 1024;

/** Batas jumlah dokumen aktif per RT (§7 aturan 9). */
export const MAKS_DOKUMEN_PER_RT = 200;

/**
 * Allowlist tipe (§7 aturan 1). Office sengaja tidak ada: dokumen Office rawan
 * makro dan sulit dibersihkan, sedangkan PDF/JPG/PNG cukup untuk semua kasus
 * yang PRD sebut (§1).
 */
export const TIPE_DIIZINKAN = [
	"application/pdf",
	"image/jpeg",
	"image/png",
] as const;
export type TipeDiizinkan = (typeof TIPE_DIIZINKAN)[number];

/** Ekstensi aman untuk nama unduhan — dipakai membentuk Content-Disposition. */
export const EKSTENSI_TIPE: Record<TipeDiizinkan, string> = {
	"application/pdf": "pdf",
	"image/jpeg": "jpg",
	"image/png": "png",
};

/**
 * Kenali tipe berkas dari MAGIC BYTES, bukan dari Content-Type klien (§7 aturan
 * 1 & 8: `dokumen.pdf.exe` harus ditolak, dan Content-Type gampang dipalsukan).
 *
 * Hanya membaca beberapa byte pertama — tidak memuat seluruh berkas.
 */
export function tipeDariMagicBytes(kepala: Uint8Array): TipeDiizinkan | null {
	const b = kepala;
	// %PDF-
	if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46)
		return "application/pdf";
	// JPEG: FF D8 FF
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		b[0] === 0x89 &&
		b[1] === 0x50 &&
		b[2] === 0x4e &&
		b[3] === 0x47 &&
		b[4] === 0x0d &&
		b[5] === 0x0a &&
		b[6] === 0x1a &&
		b[7] === 0x0a
	)
		return "image/png";
	return null;
}

/**
 * Bersihkan nama berkas untuk DISIMPAN sebagai nama tampilan.
 *
 * Buang path traversal dan karakter kendali. Nama asli hanya untuk ditampilkan
 * (§7 aturan 3) — nama objek di penyimpanan dibangkitkan server, tidak dari sini.
 *
 * Karakter kendali disaring lewat KODE, bukan regex: rentang regex kendali
 * (`\u0000-\u001f`) ditandai linter sebagai `noControlCharactersInRegex`, dan
 * menyaring per kode justru lebih jelas maksudnya.
 */
export function bersihkanNamaBerkas(nama: string): string {
	// Buang komponen path (Unix & Windows) — ambil bagian akhir saja.
	const bagianAkhir = nama.split(/[/\\]/).pop() ?? "";
	const bersih = [...bagianAkhir]
		.filter((c) => {
			const kode = c.codePointAt(0) ?? 0;
			// Buang kendali C0/C1 + DEL, dan kutip ganda (merusak header
			// Content-Disposition).
			if (kode <= 0x1f || kode === 0x7f) return false;
			if (kode >= 0x80 && kode <= 0x9f) return false;
			return c !== '"';
		})
		.join("");
	return bersih.trim().slice(0, 200) || "dokumen";
}

export const dokumenCreateSchema = z.object({
	judul: z
		.string()
		.trim()
		.min(1, "Judul wajib diisi")
		.max(MAKS_JUDUL_DOKUMEN, `Maksimal ${MAKS_JUDUL_DOKUMEN} huruf`),
	deskripsi: z
		.string()
		.trim()
		.max(MAKS_DESKRIPSI_DOKUMEN, `Maksimal ${MAKS_DESKRIPSI_DOKUMEN} huruf`)
		.optional()
		.default(""),
	kategori: z.enum(KATEGORI_DOKUMEN),
	visibilitas: z.enum(VISIBILITAS_DOKUMEN),
});

export type DokumenCreateInput = z.infer<typeof dokumenCreateSchema>;

/** Baris tab `dokumen` — bentuk apa adanya dari Sheets (semua string). */
export const DOKUMEN_HEADERS = [
	"id_dokumen",
	"judul",
	"deskripsi",
	"kategori",
	"nama_file",
	"tipe_file",
	"ukuran_bytes",
	"kunci_objek",
	"visibilitas",
	"id_rt",
	"diunggah_oleh",
	"diunggah_pada",
	"jumlah_unduhan",
	"is_aktif",
] as const;

export const TAB_DOKUMEN = "dokumen";
