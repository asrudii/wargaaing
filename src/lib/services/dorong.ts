import { env } from "@/lib/config";
import { escapeCode, escapeMd, kirimTelegram } from "@/lib/services/telegram";

/**
 * Pesan dorong ke grup pengurus. Isinya sengaja MINIM: cukup untuk memutuskan
 * apakah perlu buka aplikasi sekarang, tanpa memindahkan data warga ke luar
 * sistem. Grup Telegram bukan tempat yang tepat untuk NIK, alamat, atau nomor
 * HP pelapor.
 *
 * `url` dipakai agar pengurus bisa langsung menuju halaman kerjanya.
 */

const BASE = env.baseUrl();

/** Surat baru masuk antrean. Nama pemohon boleh — pengurus akan melihatnya. */
export function pesanSuratBaru(o: {
	jenis: string;
	nama: string;
	tiket: string;
}): string {
	return [
		`*Permohonan surat baru*`,
		`${escapeMd(o.jenis)}`,
		`Pemohon: ${escapeMd(o.nama)}`,
		`Tiket: \`${escapeCode(o.tiket)}\``,
		``,
		`[Buka antrean surat](${BASE}/surat/antrean)`,
	].join("\n");
}

/**
 * Aduan baru. TANPA isi aduan dan TANPA nomor HP pelapor: aduan bisa
 * menyangkut tetangga, dan grup Telegram sering punya anggota lebih luas
 * daripada yang berhak membaca detailnya.
 */
export function pesanAduanBaru(o: {
	kategori: string;
	urgensi: string;
	lokasi: string;
	tiket: string;
}): string {
	return [
		`*Aduan baru dari warga*`,
		`Kategori: ${escapeMd(o.kategori)} \\(${escapeMd(o.urgensi)}\\)`,
		`Lokasi: ${escapeMd(o.lokasi)}`,
		`Tiket: \`${escapeCode(o.tiket)}\``,
		``,
		`[Buka daftar aduan](${BASE}/aduan)`,
	].join("\n");
}

/** Pendaftar warga menunggu approve Ketua/Sekretaris. */
export function pesanPendaftarBaru(o: { nama: string }): string {
	return [
		`*Pendaftar warga baru*`,
		`Nama diklaim: ${escapeMd(o.nama)}`,
		``,
		`Cocokkan dengan data KK sebelum menyetujui\\.`,
		`[Tinjau pendaftar](${BASE}/pendaftar)`,
	].join("\n");
}

/**
 * Kirim tanpa menunggu dan tanpa pernah melempar. Dipakai di jalur kerja
 * warga: permohonan yang sudah tersimpan tidak boleh gagal karena Telegram.
 */
export async function dorong(teks: string): Promise<void> {
	const hasil = await kirimTelegram(teks);
	if (hasil.status === "gagal") {
		console.error("[notifikasi] Telegram gagal:", hasil.alasan);
	}
}
