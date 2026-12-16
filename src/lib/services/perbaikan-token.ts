import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Token "perbaikan KK" — tautan yang dikirim pengurus ke warga supaya warga
 * bisa memperbaiki datanya tanpa akun.
 *
 * Kenapa HMAC dan bukan tabel token: kepemilikan tautan itu sendiri yang
 * menjadi otorisasi, dan masa berlakunya ditentukan oleh STATUS KK, bukan oleh
 * catatan di server. Setelah warga mengirim perbaikan, statusnya kembali ke
 * "menunggu verifikasi" sehingga token yang sama langsung tidak berlaku lagi
 * (sekali pakai, tanpa menyimpan apa pun). Tidak ada kolom baru di spreadsheet
 * dan tidak ada migrasi untuk data yang sudah jalan.
 *
 * Token memuat RT pemilik KK: route publik tidak punya konteks tenant, dan
 * menebak RT di sini berarti perbaikan warga bisa tertulis ke spreadsheet RT
 * lain tanpa error.
 *
 * Format: `v1.<idRt>.<idKeluarga>.<kedaluwarsaMs>.<ttd>`. idRt adalah slug
 * angka dan idKeluarga adalah ULID — keduanya tanpa titik, jadi titik aman
 * sebagai pemisah.
 *
 * Server-side only: memakai AUTH_SECRET, jangan pernah diimpor komponen klien.
 */

const VERSI = "v1";
/** Masa berlaku tautan perbaikan. */
const MASA_BERLAKU_MS = 30 * 24 * 60 * 60 * 1000;

export class TokenPerbaikanError extends Error {}

function rahasia(): string {
	const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
	if (!s) {
		throw new Error(
			"AUTH_SECRET tidak diset — token perbaikan tidak bisa dibuat",
		);
	}
	return s;
}

function ttd(payload: string): string {
	return createHmac("sha256", rahasia()).update(payload).digest("base64url");
}

export type HasilToken =
	| { ok: true; idRt: string; idKeluarga: string }
	| { ok: false; alasan: "format" | "tanda_tangan" | "kedaluwarsa" };

/** Buat token untuk satu KK di satu RT. */
export function buatTokenPerbaikan(
	idRt: string,
	idKeluarga: string,
	now: Date = new Date(),
	masaBerlakuMs: number = MASA_BERLAKU_MS,
): string {
	const kedaluwarsa = String(now.getTime() + masaBerlakuMs);
	const payload = `${VERSI}.${idRt}.${idKeluarga}.${kedaluwarsa}`;
	return `${payload}.${ttd(payload)}`;
}

/**
 * Verifikasi token. Mengembalikan RT + idKeluarga kalau tanda tangan cocok dan
 * belum kedaluwarsa. Pemeriksaan status KK (harus PERLU PERBAIKAN) dilakukan
 * pemanggil — itu yang membuat token sekali pakai.
 */
export function bacaTokenPerbaikan(
	token: string,
	now: Date = new Date(),
): HasilToken {
	const bagian = token.trim().split(".");
	if (bagian.length !== 5) return { ok: false, alasan: "format" };
	const [versi, idRt, idKeluarga, kedaluwarsa, tanda] = bagian as [
		string,
		string,
		string,
		string,
		string,
	];
	if (versi !== VERSI || !idRt || !idKeluarga || !kedaluwarsa || !tanda) {
		return { ok: false, alasan: "format" };
	}
	const payload = `${versi}.${idRt}.${idKeluarga}.${kedaluwarsa}`;
	const benar = Buffer.from(ttd(payload));
	const dikirim = Buffer.from(tanda);
	// Panjang beda bikin timingSafeEqual melempar — anggap tanda tangan salah.
	if (benar.length !== dikirim.length || !timingSafeEqual(benar, dikirim)) {
		return { ok: false, alasan: "tanda_tangan" };
	}
	const batas = Number(kedaluwarsa);
	if (!Number.isFinite(batas) || batas < now.getTime()) {
		return { ok: false, alasan: "kedaluwarsa" };
	}
	return { ok: true, idRt, idKeluarga };
}

/** Tautan lengkap yang bisa dikirim pengurus lewat WhatsApp. */
export function tautanPerbaikan(origin: string, token: string): string {
	return `${origin.replace(/\/$/, "")}/perbaikan/${token}`;
}
