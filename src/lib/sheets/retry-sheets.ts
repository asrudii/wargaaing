/**
 * Retry untuk panggilan Google Sheets yang kena kuota (HTTP 429 /
 * RESOURCE_EXHAUSTED).
 *
 * Kuota Sheets API = 60 read/menit/user. Satu muat halaman eRTe memakai ~20 read
 * (mode "Semua RT" membaca 1 grid per RT, dan dashboard membaca keluarga+warga
 * tiap RT), jadi tiga muat beruntun sudah menembus batas — dan kegagalannya
 * muncul sebagai HTTP 500 ke warga. Kuota itu jendela per menit: jeda beberapa
 * detik sudah cukup, jadi mengulang hampir selalu berhasil.
 *
 * HANYA untuk operasi baca. Operasi tulis tidak diulang otomatis: kalau balasan
 * `batchUpdate` hilang di jaringan, mengulangnya bisa menulis dua kali. Kegagalan
 * tulis tetap harus muncul ke pemanggil.
 *
 * ponytail: batas 60/menit bisa dinaikkan di Google Cloud, dan `aggregateFlat`
 * bisa memakai `values.batchGet` supaya sekali baca mengambil banyak tab —
 * keduanya lebih murah daripada mengulang. Retry ini menahan gejala supaya warga
 * tidak melihat daftar kosong.
 */

/** Error apa pun yang menandakan kuota habis (bukan error logika). */
export function kuotaHabis(err: unknown): boolean {
	const e = err as {
		code?: number | string;
		status?: number | string;
		statusCode?: number;
		response?: { status?: number; data?: { error?: { status?: string } } };
		message?: string;
	};
	if (!e) return false;
	const kode = [e.code, e.status, e.statusCode, e.response?.status];
	if (kode.some((k) => Number(k) === 429)) return true;
	const label = [
		e.response?.data?.error?.status,
		typeof e.code === "string" ? e.code : "",
		e.message,
	]
		.join(" ")
		.toUpperCase();
	return (
		label.includes("RESOURCE_EXHAUSTED") ||
		label.includes("RATE_LIMIT_EXCEEDED") ||
		label.includes("QUOTA_EXCEEDED") ||
		label.includes("RATE LIMIT EXCEEDED")
	);
}

/** Jeda naik eksponensial + jitter: 400ms, 1s, 2.4s-ish. */
function jedaBawaan(percobaan: number): number {
	const dasar = 400 * 2 ** (percobaan - 1);
	return dasar + Math.random() * dasar;
}

const tidurBawaan = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Jalankan `fn`, ulangi HANYA kalau errornya kuota habis.
 *
 * `tidur` dan `jeda` bisa disuntik supaya test tak perlu timer asli.
 */
export async function denganRetryKuota<T>(
	fn: () => Promise<T>,
	opsi?: {
		percobaan?: number;
		jeda?: (percobaan: number) => number;
		tidur?: (ms: number) => Promise<void>;
	},
): Promise<T> {
	const maks = opsi?.percobaan ?? 3;
	const jeda = opsi?.jeda ?? jedaBawaan;
	const tidur = opsi?.tidur ?? tidurBawaan;

	let terakhir: unknown;
	for (let n = 1; n <= maks; n++) {
		try {
			return await fn();
		} catch (err) {
			terakhir = err;
			// Hanya kuota yang layak diulang. Error lain (range salah, sheet
			// hilang, izin) diteruskan apa adanya — mengulangnya cuma menambah
			// beban dan menyembunyikan bug.
			if (n === maks || !kuotaHabis(err)) throw err;
			await tidur(jeda(n));
		}
	}
	throw terakhir;
}
