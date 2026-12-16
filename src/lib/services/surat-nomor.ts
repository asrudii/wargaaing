/**
 * Penomoran & kode verifikasi surat (PRD §4.4, §4.5).
 * Dipisah dari service supaya bisa diuji tanpa menyentuh Sheets.
 */

const ROMAWI = [
	"I",
	"II",
	"III",
	"IV",
	"V",
	"VI",
	"VII",
	"VIII",
	"IX",
	"X",
	"XI",
	"XII",
];

/** Bulan romawi, konvensi surat dinas Indonesia. */
export function bulanRomawi(d: Date): string {
	return ROMAWI[d.getMonth()] ?? "";
}

/**
 * Format nomor surat: `NNN/RT{rt}-RW{rw}/{bulan romawi}/{tahun}`.
 * Contoh: `012/RT03-RW05/VIII/2026`.
 *
 * `urut` diturunkan dari nomor baris yang DIPUTUSKAN SERVER saat append
 * (§4.4) — bukan dari hitungan client, supaya dua approval bersamaan tidak
 * pernah mendapat nomor sama.
 *
 * Keputusan: satu urutan untuk semua jenis surat (§11 no.1). Lebih sederhana,
 * mustahil bentrok antar jenis, dan cocok dengan buku agenda RT yang juga
 * bernomor tunggal.
 */
export function formatNomorSurat(
	urut: number,
	rt: string,
	rw: string,
	d: Date,
): string {
	const n = String(urut).padStart(3, "0");
	const rtP = (rt || "00").padStart(2, "0");
	const rwP = (rw || "00").padStart(2, "0");
	return `${n}/RT${rtP}-RW${rwP}/${bulanRomawi(d)}/${d.getFullYear()}`;
}

/** Alfabet tanpa 0/O/1/I/L — kode ini dibacakan dan diketik manual. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomCode(len: number): string {
	const bytes = new Uint8Array(len);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/**
 * Kode verifikasi 8 karakter ACAK (§4.5) — sengaja bukan turunan nomor surat.
 * Nomor surat berurutan; kalau kode verifikasi ikut berurutan, siapa pun bisa
 * menebak kode surat orang lain dan membaca halaman verifikasinya.
 */
export function newKodeVerifikasi(): string {
	return randomCode(8);
}

/** Nomor tiket permohonan yang dipegang warga. Format: SRT-XXXXXX. */
export function newTiketSurat(): string {
	return `SRT-${randomCode(6)}`;
}

/**
 * Samarkan nama untuk halaman verifikasi publik (§4.5): siapa pun bisa
 * memindai QR, jadi nama penuh tidak boleh tampil (UU 27/2022).
 * "BUDI SANTOSO" → "BUDI S***"
 */
export function samarkanNama(nama: string): string {
	const parts = nama.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "—";
	const [first, ...rest] = parts;
	if (rest.length === 0) {
		// Nama tunggal: tampilkan 3 huruf pertama saja.
		return first.length <= 3 ? first : `${first.slice(0, 3)}***`;
	}
	return `${first} ${rest.map((w) => `${w[0]}***`).join(" ")}`;
}

/**
 * Masa berlaku surat pengantar: 30 hari (§11 no.4).
 * Dicantumkan karena pengantar tanpa batas waktu bisa dipakai berulang
 * bertahun-tahun setelah keadaan warga berubah — itu justru yang membuat
 * surat pengantar kehilangan makna.
 */
export const MASA_BERLAKU_HARI = 30;

export function tanggalBerlaku(terbit: Date): Date {
	const d = new Date(terbit);
	d.setDate(d.getDate() + MASA_BERLAKU_HARI);
	return d;
}

/** true kalau surat sudah lewat masa berlaku. */
export function sudahKedaluwarsa(terbitIso: string, now = new Date()): boolean {
	if (!terbitIso) return false;
	const t = new Date(terbitIso);
	if (Number.isNaN(t.getTime())) return false;
	return now.getTime() > tanggalBerlaku(t).getTime();
}
