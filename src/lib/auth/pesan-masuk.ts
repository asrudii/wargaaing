/**
 * Pesan galat form masuk.
 *
 * Form masuk SENGAJA tidak membedakan "username tak ada" dari "sandi salah"
 * (mencegah user enumeration). Tapi itu bukan alasan menyebut SEMUA kegagalan
 * sebagai sandi salah: kalau server gagal membaca data (kuota Sheets habis),
 * warga yang kata sandinya BENAR diberi tahu bahwa sandinya salah — lalu ia
 * mengganti sandi, mencoba berulang, atau menyimpulkan "daftarnya gagal".
 *
 * Temuan 20 Sep: 60 login beruntun dengan kredensial BENAR → 6 gagal
 * (`error=Configuration`, ~10 s) karena kuota Sheets. UI menampilkan "sandi
 * salah" untuk semuanya. Jadi di sini hanya `CredentialsSignin` yang berarti
 * kredensial salah; sisanya jujur sebagai gangguan sementara.
 */

/** Hasil `signIn()` dari next-auth/react (bagian yang kita pakai). */
export type HasilMasuk = { error?: string | null; code?: string | null };

export function pesanMasuk(hasil: HasilMasuk): string {
	if (!hasil.error) return "";
	if (hasil.error === "CredentialsSignin") {
		return "Username/email atau kata sandi salah.";
	}
	if (hasil.error === "MissingCSRF") {
		// Cookie CSRF hilang/kadaluwarsa (mis. halaman lama setelah deploy).
		return "Sesi halaman kedaluwarsa. Muat ulang halaman, lalu coba lagi.";
	}
	return "Server sedang sibuk. Tunggu sebentar, lalu coba lagi.";
}
