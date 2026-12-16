/**
 * Logika pemilihan RT untuk form publik — TANPA React.
 *
 * Dipisah dari `pilih-rt.tsx` (yang memuat komponen) supaya bisa diuji tanpa
 * merender React. Semua aturan "RT mana yang dipakai" ada di sini.
 */

export type RtPilihan = {
	id_rt: string;
	nama_rt: string;
	rw: string;
	kelurahan: string;
};

/**
 * Tambahkan `?rt=` ke endpoint kalau RT sudah dipilih.
 * Satu RT (atau registry kosong) -> URL tak berubah.
 */
export function withRt(endpoint: string, idRt: string): string {
	if (!idRt) return endpoint;
	const sep = endpoint.includes("?") ? "&" : "?";
	return `${endpoint}${sep}rt=${encodeURIComponent(idRt)}`;
}

/** RT terpilih efektif: satu-satunya RT dipakai otomatis. */
export function rtEfektif(daftar: RtPilihan[] | null, dipilih: string): string {
	if (daftar && daftar.length === 1) return daftar[0].id_rt;
	return dipilih;
}

/**
 * Apakah warga masih HARUS memilih RT sebelum boleh lanjut?
 *
 * Dipakai untuk menahan langkah, jadi jawabannya harus berdasarkan RT EFEKTIF,
 * bukan nilai yang tersimpan. Beda ini yang dulu membuat form /daftar-kk macet
 * di instalasi satu RT: pemilihnya disembunyikan (benar — nol pertanyaan), tapi
 * `pubPilih` tak pernah terisi, dan penjaga langkah membaca `!pubPilih` lalu
 * mengembalikan warga ke langkah 1 setiap kali menekan Lanjut — tanpa pesan.
 *
 * `null` = registry belum dimuat. Jangan blokir: menunggu bukan gagal.
 */
export function perluPilihRt(
	daftar: RtPilihan[] | null,
	dipilih: string,
): boolean {
	if (!daftar || daftar.length <= 1) return false;
	return !rtEfektif(daftar, dipilih);
}
