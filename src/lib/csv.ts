/**
 * Satu sel CSV yang aman dibuka di Excel.
 *
 * Dua hal, dan keduanya pernah jadi lubang di repo ini:
 *
 *  1. Kutip nilai yang mengandung `"`, `,`, `\n`, atau `\r` (RFC 4180).
 *  2. Netralkan nilai yang DIMULAI `=`, `+`, `-`, `@`, TAB, atau CR. Excel dan
 *     LibreOffice membacanya sebagai FORMULA, dan isinya bisa datang dari luar
 *     batas kewenangan pembaca: `nama_lengkap` diisi warga sendiri lewat
 *     /lengkapi (jadi warga bisa menanam formula yang jalan di mesin pengurus
 *     yang mengunduh daftar warga), dan `keterangan` kas sebuah RT ikut masuk
 *     ke unduhan RW lewat mode "Semua RT". Awalan `'` membuat Excel
 *     memperlakukannya sebagai teks biasa, bukan menjalankannya.
 *
 * Fungsi ini SATU tempat untuk dua aturan itu. Sebelumnya tiap route ekspor
 * punya salinannya sendiri — tiga salinan, dan perbaikan harus diulang tiga
 * kali; salinan yang tertinggal adalah persis cara lubang ini hidup kembali.
 */
export function selCsv(v: string): string {
	const aman = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
	if (/[",\n\r]/.test(aman)) return `"${aman.replace(/"/g, '""')}"`;
	return aman;
}
