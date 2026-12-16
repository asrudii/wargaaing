/**
 * Tanggal (YYYY-MM-DD) tanpa jebakan zona waktu.
 *
 * `new Date("2026-09-12")` diperlakukan sebagai UTC tengah malam, sehingga
 * di zona barat `.getDate()` bisa menghasilkan hari sebelumnya. Semua fungsi
 * di sini bekerja di waktu lokal supaya tanggal yang dipilih pengguna tidak
 * pernah bergeser sehari.
 *
 * ponytail: kalender Gregorian saja. Kalau perlu hijriah/jawa, tambahkan
 * fungsi konversi terpisah — jangan ubah fungsi ini.
 */

/** Date lokal ke YYYY-MM-DD. */
export function keIso(d: Date): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

/** Tanggal hari ini (lokal) sebagai YYYY-MM-DD. */
export function hariIni(now: Date = new Date()): string {
	return keIso(now);
}

/** YYYY-MM-DD ke Date lokal (tengah hari, aman dari pergeseran DST). */
export function keTanggal(iso: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
	if (!m) return null;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const out = new Date(y, mo - 1, d, 12, 0, 0, 0);
	// Tolak tanggal yang meluber (mis. 2026-02-31 jadi 3 Mar).
	if (
		out.getFullYear() !== y ||
		out.getMonth() !== mo - 1 ||
		out.getDate() !== d
	) {
		return null;
	}
	return out;
}

/** Rentang tanggal lahir yang masuk akal: 1900 sampai hari ini. */
export function batasTanggalLahir(now: Date = new Date()): {
	batasBawah: Date;
	batasAtas: Date;
} {
	return {
		batasBawah: new Date(1900, 0, 1, 12),
		batasAtas: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12),
	};
}

export type HasilTanggal = { ok: true } | { ok: false; pesan: string };

/**
 * Validasi tanggal lahir. Tanggal masa depan ditolak (laporan 12 Sep), begitu
 * juga tanggal sebelum 1900 dan tanggal yang tidak ada di kalender.
 */
export function validasiTanggalLahir(
	iso: string,
	now: Date = new Date(),
): HasilTanggal {
	const t = keTanggal(iso);
	if (!t) return { ok: false, pesan: "Tanggal tidak valid" };
	const { batasBawah, batasAtas } = batasTanggalLahir(now);
	if (t > batasAtas) {
		return { ok: false, pesan: "Tanggal lahir tidak boleh di masa depan" };
	}
	if (t < batasBawah) {
		return { ok: false, pesan: "Tanggal lahir tidak wajar (sebelum 1900)" };
	}
	return { ok: true };
}

/** "12 September 2026" untuk ditampilkan di tombol picker. */
export function formatTanggalId(iso: string): string {
	const t = keTanggal(iso);
	if (!t) return "";
	return t.toLocaleDateString("id-ID", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

/**
 * Bulan berjalan (YYYY-MM) di waktu LOKAL.
 *
 * `new Date().toISOString().slice(0, 7)` terlihat sama dan tidak: `toISOString()`
 * memberi bulan UTC, sehingga sebelum pukul 07:00 WIB ia masih bulan lalu —
 * halaman terbuka di bulan yang salah tanpa ada yang menyadarinya.
 */
export function bulanSekarang(now = new Date()): string {
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Geser bulan (YYYY-MM) sebanyak `delta`, di waktu LOKAL.
 *
 * Versi lama membangun `new Date("YYYY-MM-01T00:00:00")` — tengah malam LOKAL —
 * lalu membacanya kembali lewat `toISOString()`, yang memindahkannya ke UTC.
 * Di WIB (−7 jam) tanggalnya jatuh ke hari sebelumnya, jadi "bulan berikutnya"
 * mendarat di bulan yang SAMA dan "sebelumnya" melompat DUA bulan.
 *
 * Semua di sini bekerja pada komponen lokal, dan harinya selalu 1 pukul 12:00
 * supaya tak ada pergeseran zona waktu maupun luberan akhir bulan (31 di bulan
 * pendek).
 */
export function geserBulan(bulan: string, delta: number): string {
	const [y, m] = bulan.split("-").map(Number);
	if (!y || !m || m < 1 || m > 12) return bulan;
	const d = new Date(y, m - 1 + delta, 1, 12, 0, 0, 0);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-10" → "Oktober 2026". Nilai tak terbaca dikembalikan apa adanya. */
export function labelBulan(bulan: string): string {
	const [y, m] = bulan.split("-").map(Number);
	if (!y || !m || m < 1 || m > 12) return bulan;
	return new Date(y, m - 1, 1, 12, 0, 0, 0).toLocaleDateString("id-ID", {
		month: "long",
		year: "numeric",
	});
}

/**
 * Rentang satu bulan penuh (YYYY-MM-DD), di waktu LOKAL.
 *
 * Hari terakhir DIHITUNG (`new Date(y, m, 0)` = hari terakhir bulan `m-1`),
 * tidak ditempel "-31": server membandingkan tanggal sebagai teks sehingga
 * angka 31 tidak akan cocok dengan apa pun, tapi LABELNYA dibaca manusia — dan
 * "1 Februari – 28 Februari" benar, sementara "1 Februari – 31 Februari" tidak
 * ada. `null` untuk bulan yang bentuknya tidak sah; pemanggil yang memutuskan
 * apa artinya itu.
 */
export function rentangBulan(
	bulan: string,
): { dari: string; sampai: string } | null {
	const [y, m] = bulan.split("-").map(Number);
	if (!y || !m || m < 1 || m > 12) return null;
	return { dari: `${bulan}-01`, sampai: keIso(new Date(y, m, 0, 12, 0, 0, 0)) };
}
