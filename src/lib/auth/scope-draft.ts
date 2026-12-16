/**
 * Scope penyimpanan draft per-akun untuk localStorage.
 *
 * KENAPA perlu
 * ------------
 * Draft form KK (`erte:draft:keluarga-baru`) memuat PII warga: NIK, nomor KK,
 * nama, alamat. Kuncinya dulu GLOBAL, tanpa akun. Di perangkat yang dipakai
 * bergantian (HP kantor RT, HP keluarga), pengurus B membuka form dan langsung
 * melihat draft milik pengurus A.
 *
 * ⚠️ Beda dari bug cache antar-akun (yang ditutup dengan muat ulang dokumen):
 * draft ada di **localStorage**, jadi ia SELAMAT melewati muat ulang. Muat ulang
 * penuh TIDAK menutup celah ini — kuncinya yang harus dipisah.
 *
 * KENAPA HASH, bukan email mentah
 * -------------------------------
 * Kunci localStorage terbaca oleh skrip apa pun di origin yang sama, dan ikut
 * terlihat di DevTools. Menaruh email mentah di sana menyebarkan PII yang tidak
 * perlu. Hash pendek sudah cukup untuk MEMISAHKAN draft antar akun.
 *
 * FNV-1a 32-bit — BUKAN untuk keamanan, hanya pemisah yang murah dan deterministik
 * (pemanggilnya adalah komponen server DAN komponen klien; tidak boleh pakai
 * crypto async). Tabrakan dua email di satu perangkat praktis tidak terjadi; kalau
 * pun terjadi, akibatnya draft terbagi antar dua akun — bukan data salah tenant,
 * karena tenant TIDAK ikut masuk ke kunci ini.
 */
export function scopeDraft(email?: string | null): string {
	if (!email) return "publik";
	let h = 0x811c9dc5;
	const s = email.trim().toLowerCase();
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(36);
}
