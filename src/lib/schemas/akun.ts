import { z } from "zod";

/**
 * Akun lokal: daftar sendiri (username + email + kata sandi) lalu masuk dengan
 * salah satu dari keduanya.
 *
 * Alasan dua identitas: warga sering lupa alamat email yang dipakai saat daftar,
 * tapi hafal username-nya. Email tetap WAJIB karena ia kunci baris di tab
 * `users` (satu baris per email) — bukan sekadar cara masuk.
 */

/** Username: huruf kecil semua saat disimpan, boleh angka/titik/garis bawah. */
const usernameField = z
	.string()
	.trim()
	.regex(
		/^[A-Za-z0-9._]{3,30}$/,
		"Username 3–30 huruf, boleh huruf/angka/titik/garis bawah",
	)
	.transform((s) => s.toLowerCase());

const emailField = z
	.string()
	.trim()
	.email("Email tidak valid")
	.transform((s) => s.toLowerCase());

/**
 * Kekuatan kata sandi minimum.
 *
 * DILONGGARKAN Udi 2026-09-28: "password jangan terlalu ketat. buat minimal 5
 * karakter aja".
 *
 * Sebelumnya: min 8 + WAJIB huruf kecil + huruf besar + angka. Aturan itu
 * memantulkan warga yang mendaftar dari HP — dan yang bikin mereka gagal
 * biasanya `huruf besar`, bukan panjangnya. Untuk aplikasi RT yang datanya
 * tersimpan di spreadsheet masing-masing RT, gerbang seketat itu lebih banyak
 * menolak warga yang sah daripada menahan penyusup.
 *
 * Sekarang: HANYA panjang, minimum 5. Syarat kelas karakter dibuang.
 *
 * Yang DIPERTAHANKAN: batas atas 72. Itu bukan soal kekuatan, tapi teknis —
 * di atas 72 byte, bcrypt/argon memotong sisanya diam-diam, sehingga dua sandi
 * berbeda bisa dianggap sama. Membiarkannya berarti pemakai merasa terlindungi
 * padahal tidak.
 */
const PANJANG_MIN_SANDI = 5;
const PANJANG_MAKS_SANDI = 72;

/**
 * Satuan aturan kata sandi, DIEKSPOR supaya form ganti sandi memakai aturan yang
 * sama persis — bukan menyalinnya. Dua definisi yang terpisah adalah cara paling
 * halus untuk membuat "ganti sandi" menolak sandi yang tadi diterima saat daftar.
 */
export const kataSandiField = z
	.string()
	.min(PANJANG_MIN_SANDI, `Kata sandi minimal ${PANJANG_MIN_SANDI} karakter`)
	.max(
		PANJANG_MAKS_SANDI,
		`Kata sandi maksimal ${PANJANG_MAKS_SANDI} karakter`,
	);

/**
 * Form daftar akun: nama, username, email, kata sandi — keempatnya WAJIB.
 *
 * HANYA bikin akun. KK/NIK/HP TIDAK di sini: itu diisi di `/lengkapi`, langkah
 * berikutnya yang memang punya RT + nama sesuai KTP. Menaruhnya juga di sini
 * membuat warga mengisi dua kali, dan yang di /daftar tidak pernah dipakai
 * memutuskan apa pun karena gerbang tetap memantulkan semua akun `pending` ke
 * /lengkapi.
 */
export const daftarAkunSchema = z.object({
	nama: z
		.string()
		.trim()
		.min(3, "Tulis nama lengkap")
		.max(100, "Maksimal 100 huruf"),
	username: usernameField,
	email: emailField,
	kata_sandi: kataSandiField,
});

export type DaftarAkunInput = z.infer<typeof daftarAkunSchema>;

/**
 * Form masuk. `identitas` menerima username ATAU email — satu kolom, karena
 * memaksa warga memilih "tipe akun" dulu adalah pertanyaan yang tidak perlu.
 *
 * Nama field `password` (bukan `kata_sandi`) MENGIKUTI kunci di
 * `Credentials({ credentials: { … } })` pada `lib/auth/index.ts`. Auth.js
 * menyalurkan objek kredensial apa adanya ke `authorize()`, jadi kunci di sini
 * dan di sana harus sama persis — beda satu huruf = login selalu gagal tanpa
 * pesan apa pun, karena `safeParse` menolaknya sebagai input tak valid.
 */
export const masukSchema = z.object({
	identitas: z.string().trim().min(3, "Isi username atau email"),
	password: z.string().min(1, "Isi kata sandi"),
});

export type MasukInput = z.infer<typeof masukSchema>;
