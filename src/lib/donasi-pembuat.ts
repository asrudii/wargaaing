/**
 * Donasi untuk PEMBUAT aplikasi (opensource).
 *
 * Beda tegas dari `@/lib/services/donasi`: modul itu mengelola donasi KEGIATAN
 * RT — uangnya masuk ke kas RT dan tercatat di tab `donasi`/`donasi_kontribusi`.
 * Yang ini uangnya masuk ke PEMBUAT aplikasi lewat Saweria, tidak pernah
 * menyentuh spreadsheet siapa pun.
 *
 * DI-HARDCODE, TIDAK LAGI DARI ENV (Udi 2026-09-28: "hardcode tolol").
 *
 *   Sebelumnya tautannya dibaca dari `DONASI_SAWERIA_URL`, dengan alasan "jangan
 *   menulis URL karangan". Niatnya benar, tapi akibatnya tombolnya TIDAK PERNAH
 *   muncul di staging: Vercel hanya menyuntikkan env saat deploy dimulai, dan
 *   mengubahnya menuntut login + redeploy manual. Untuk sesuatu yang cuma perlu
 *   dinilai tampilannya, itu berbelit tanpa manfaat.
 *
 *   Sekarang tautannya ditulis langsung di sini. Ganti SATU BARIS di
 *   `TAUTAN_SAWERIA` saat akun aslinya siap, lalu push — tombolnya langsung
 *   ikut berubah di lokal, staging, dan produksi sekaligus.
 *
 * ⚠️ Sebelum 18 Okt 2026 nilai di sini adalah PENAMPUNG: `@eRTe-belum-ada`,
 *    akun yang tidak ada — pengklik mendarat di halaman Saweria kosong.
 *    Sekarang berisi akun PEMILIK APLIKASI yang sudah diverifikasi hidup
 *    (halaman Saweria-nya menjawab HTTP 200 dan memuat username itu).
 */

/**
 * Tautan Saweria pemilik aplikasi. GANTI BARIS INI saat akun aslinya siap.
 * Bentuk wajib: https://saweria.co/<username> — tanpa www, tanpa path tambahan.
 */
export const TAUTAN_SAWERIA = "https://saweria.co/asruday";

/** Awalan yang dipotong untuk mengambil username dari tautan. */
const AWALAN = "https://saweria.co/";

/** Platform donasi yang didukung. Hanya Saweria untuk sekarang. */
export type PlatformDonasi = "saweria";

export interface InfoDonasi {
	/** Tautan sah & siap dipakai. */
	aktif: boolean;
	/** Tautan yang sudah divalidasi. */
	tautan: string;
	/** Username Saweria, untuk label "Dukung @nama". */
	username: string;
}

const POLA: Record<PlatformDonasi, RegExp> = {
	// https://saweria.co/<username> — tanpa www, tanpa path tambahan.
	saweria: /^https:\/\/saweria\.co\/[A-Za-z0-9_-]+$/,
};

/**
 * Konfigurasi donasi yang dipakai seluruh UI.
 *
 * Tidak melempar saat tautan salah bentuk: fitur ini opsional, dan satu salah
 * tulis tidak boleh menjatuhkan halaman yang merender footer. Yang tidak sah
 * dilaporkan sebagai nonaktif, dan pemanggil memutuskan tidak menampilkan
 * tombolnya.
 */
export function infoDonasi(sumberTautan: string = TAUTAN_SAWERIA): InfoDonasi {
	const tautan = sumberTautan.trim();
	if (!tautan || !POLA.saweria.test(tautan)) {
		return { aktif: false, tautan: "", username: "" };
	}

	const username = tautan.slice(AWALAN.length);
	if (!username) return { aktif: false, tautan: "", username: "" };

	return { aktif: true, tautan, username };
}
