import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Password hashing via node:crypto scrypt — stdlib, no bcrypt/argon2 dep.
 * Format: "<saltHex>:<hashHex>". Server-side only.
 */

const KEYLEN = 64;

export function hashPassword(password: string): string {
	const salt = randomBytes(16);
	const hash = scryptSync(password, salt, KEYLEN);
	return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
	const [saltHex, hashHex] = stored.split(":");
	if (!saltHex || !hashHex) return false;
	const expected = Buffer.from(hashHex, "hex");
	const actual = scryptSync(password, Buffer.from(saltHex, "hex"), KEYLEN);
	// Length guard: timingSafeEqual throws on mismatched lengths.
	if (expected.length !== actual.length) return false;
	return timingSafeEqual(actual, expected);
}

/**
 * Kata sandi awal akun yang dibuat superadmin.
 *
 * Dipakai DUA tempat: saat menulis hash akun baru, dan saat memeriksa apakah
 * sebuah akun masih memakai sandi default (untuk peringatan). Konstanta di sini
 * supaya keduanya tidak bisa menyimpang — dulu nilai yang sama ditulis di dua
 * berkas, dan perubahan di satu sisi membuat peringatan berhenti muncul tanpa
 * error apa pun.
 */
export const SANDI_AWAL = "123456";

/**
 * Apakah `stored` masih hash dari kata sandi awal?
 *
 * Dipakai untuk memunculkan peringatan "ganti sandimu". Sengaja membandingkan
 * HASH, bukan menyimpan kolom penanda: tidak perlu ubah struktur sheet, dan
 * jawabannya selalu benar — termasuk saat warga sengaja mengganti sandinya
 * KEMBALI ke nilai awal, di mana peringatan memang harus muncul lagi.
 */
export function masihSandiAwal(stored: string): boolean {
	return verifyPassword(SANDI_AWAL, stored);
}
