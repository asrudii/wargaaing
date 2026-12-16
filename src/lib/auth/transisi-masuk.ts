/**
 * Transisi SETELAH kredensial diterima di `/masuk`.
 *
 * KENAPA ini modul tersendiri, dan bukan dua baris di dalam komponen
 * -----------------------------------------------------------------
 * Karena inilah satu-satunya baris yang membedakan "akun berganti bersih"
 * dari "data akun lama masih tersaji". Ia pernah salah, dan salahnya tidak
 * terdeteksi selama 10 hari — lihat "KENAPA HARUS MUAT ULANG PENUH" di bawah.
 * Ditaruh di sini supaya bisa diuji PERILAKUNYA (lihat transisi-masuk.test.ts),
 * bukan sekadar keberadaan teksnya di dalam sebuah komponen.
 *
 * KENAPA HARUS MUAT ULANG PENUH (BUG 17 OKT — "harus refresh dulu")
 * -----------------------------------------------------------------
 * Berpindah akun lewat navigasi LUNAK (`router.replace()` + `router.refresh()`)
 * membuat memori tab tetap hidup. Akibatnya cache React Query milik akun LAMA
 * masih dipakai akun BARU:
 *
 *   masuk sebagai Ketua RW  -> qk.donasi("") terisi data RW
 *     -> Keluar  (soft nav ke /masuk)     <- memori tab TIDAK dibuang
 *     -> masuk sebagai Ketua RT (soft nav) <- entri cache lama masih "segar"
 *                                             (staleTime 60 detik)
 *     -> /donasi menyajikan data RW, bukan data RT
 *     -> baru benar setelah pengguna menekan refresh
 *
 * `router.*` mempertahankan SELURUH state JS tab: cache React Query, store
 * zustand RT (`@/lib/tenant/rt-store`), dan Router Cache Next. Yang membuang
 * semuanya hanya muat ulang dokumen penuh — termasuk state yang belum
 * terpikirkan saat ini.
 *
 * Jalan lain yang PERNAH dicoba dan TIDAK bekerja: komponen `PembersihSesi`
 * yang memanggil `qc.clear()` saat `session.user.email` berubah. Ia membaca
 * `SessionContext` dari `next-auth/react`, padahal aplikasi ini TIDAK memasang
 * `SessionProvider` di mana pun (sesinya server-side, lewat `auth()`). Jadi
 * `akun` selalu `""` dan `qc.clear()` TIDAK PERNAH jalan. Komponennya sudah
 * dihapus; jangan dihidupkan lagi tanpa sumber identitas yang benar-benar ada
 * di klien.
 *
 * `replace`, bukan `assign`: setelah masuk, tombol back TIDAK boleh membawa
 * pengguna kembali ke halaman `/masuk`.
 */
export function masukKeDasbor(tujuan = "/dashboard"): void {
	window.location.replace(tujuan);
}
