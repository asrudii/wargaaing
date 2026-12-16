import type { AccountStatus } from "@/lib/auth";

/**
 * Gerbang data wajib: RT + nama harus ada SEBELUM dashboard.
 *
 * Alasan: setelah login Google, aplikasi tidak tahu siapa orangnya dan di RT mana
 * ia tinggal. Dashboard penuh untuk akun tanpa identitas membuat layar yang
 * tampak bisa dipakai padahal datanya bukan milik siapa pun; dan Ketua RT tak
 * punya bahan apa pun untuk memutuskan pendaftarannya.
 *
 * Fungsi ini sengaja MURNI (tanpa Sheets, tanpa sesi) supaya aturannya bisa diuji
 * tanpa memalsukan seluruh lapisan auth — dan supaya satu definisi "perlu
 * lengkapi" dipakai bersama oleh layout (gerbang) dan halaman kartu status.
 */
export type RingkasAkun = {
	status?: AccountStatus | string | null;
	idRt?: string | null;
	namaKlaim?: string | null;
	role?: string | null;
};

/**
 * true = akun belum boleh masuk dashboard, harus isi form dulu.
 *
 * HANYA untuk status `pending`. Itu yang belum pernah diputuskan pengurus, jadi
 * satu-satunya keadaan di mana "belum ada identitas" berarti "belum mengisi".
 *
 * Akun `aktif` tidak digerbang — warga lama id_rt-nya diisi pengurus langsung
 * tanpa lewat form klaim, dan superadmin memang tak punya `id_rt` sama sekali
 * (ia melihat semua RT). Menggerbang mereka mengunci orang yang sudah berhak.
 *
 * Akun `ditolak`/`nonaktif` juga tidak digerbang: yang mereka butuhkan adalah
 * melihat ALASANNYA di kartu status, bukan diminta mengisi form berulang.
 *
 * `rw` juga tidak digerbang: pengurus RW memang TIDAK punya `id_rt` — RT-nya
 * adalah semua RT. Memintanya memilih satu RT berarti memaksanya berbohong,
 * dan pilihannya itu tak akan pernah dipakai.
 */
export function perluLengkapiData(u: RingkasAkun | null | undefined): boolean {
	if (u?.status !== "pending") return false;
	if (u.role === "rw") return false;
	// Wajib menurut instruksi: RT dan nama. Keduanya dipakai Ketua RT untuk
	// memastikan orang ini benar warga di RT yang ia pilih.
	return !(u.idRt && u.namaKlaim?.trim());
}

/**
 * Gerbang identitas yang membaca baris Sheets FRESH (cache dilewati).
 *
 * Dipakai layout `(app)`. Sengaja dipisah dari `perluLengkapiData` yang murni
 * supaya aturannya tetap bisa diuji tanpa memalsukan lapisan Sheets.
 *
 * Kenapa harus fresh: cache 60 s hidup PER INSTANCE serverless. Warga yang baru
 * mengirim klaim sudah membatalkan cache di instance yang menangani PUT, tapi
 * render layout bisa mendarat di instance lain yang masih memegang snapshot lama
 * — gerbang melihat `id_rt` kosong dan memantulkan warga yang SUDAH berhasil
 * kembali ke /lengkapi. Warga mentok di situ walau kirimannya sukses (bug 20 Sep).
 *
 * Biaya: satu pembacaan Sheets per muat layout, bukan per halaman. Lebih murah
 * daripada warga yang tidak bisa masuk aplikasi setelah berhasil mendaftar.
 */
export async function perluLengkapiDataUntuk(
	bacaBaris: () => Promise<RingkasAkun | null>,
): Promise<boolean> {
	return perluLengkapiData(await bacaBaris());
}
