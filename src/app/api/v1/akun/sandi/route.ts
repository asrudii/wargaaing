import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { hashPassword, SANDI_AWAL, verifyPassword } from "@/lib/auth/password";
import { env } from "@/lib/config";
import { kataSandiField } from "@/lib/schemas/akun";
import { getRawFresh, setKataSandi } from "@/lib/sheets/users";

export const runtime = "nodejs";

/**
 * Ganti kata sandi sendiri (semua peran, termasuk di luar pengurus).
 *
 * Tiga jalur yang sengaja DITOLAK, dan alasannya beda-beda:
 *
 * 1. Akun bootstrap (`BOOTSTRAP_EMAIL` dari env). Ia tidak punya baris di tab
 *    `users` — sandinya hash di environment, bukan di sheet. Menulis hash baru
 *    ke baris yang tidak ada akan "berhasil" tanpa efek apa pun, lalu pemiliknya
 *    mengira sandi sudah berganti padahal login berikutnya tetap sandi lama.
 *    Pesannya mengarahkan ke jalur yang benar, bukan sekadar menolak.
 *
 * 2. Akun Google tanpa hash. Tidak ada sandi lama untuk diverifikasi, jadi
 *    permintaan "sandi lama" selalu gagal dan pemakainya buntu. Untuk akun
 *    seperti ini jalur yang benar adalah masuk lewat Google.
 *
 * 3. Sesi yang tidak punya email. Tidak seharusnya terjadi, tapi menebak email
 *    target dari input klien berarti siapa pun bisa mengganti sandi akun lain.
 */
const schema = z.object({
	sandiLama: z.string().min(1, "Isi kata sandi sekarang"),
	// Aturan panjang diambil dari `@/lib/schemas/akun` — satu sumber kebenaran.
	// Sebelumnya aturannya DISALIN di sini, dan itulah cara dua tempat bisa
	// berbeda diam-diam: form mendaftar melonggarkan aturan, tapi ganti sandi
	// masih menolak sandi yang sama.
	sandiBaru: kataSandiField,
});

function tolak(code: string, message: string, status = 400) {
	return NextResponse.json(
		{ data: null, error: { code, message } },
		{ status },
	);
}

export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user?.email) {
		return tolak("UNAUTHENTICATED", "Sesi habis. Masuk lagi.", 401);
	}

	const parsed = schema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}
	const { sandiLama, sandiBaru } = parsed.data;
	const email = session.user.email.toLowerCase();

	if (email === (env.bootstrapEmail() ?? "").toLowerCase()) {
		return tolak(
			"AKUN_BOOTSTRAP",
			"Kata sandi akun ini diatur lewat konfigurasi server, bukan dari sini. Hubungi pengelola aplikasi.",
		);
	}

	const baris = await getRawFresh(email);
	if (!baris) {
		return tolak(
			"AKUN_TAK_ADA",
			"Akunmu tidak ditemukan. Hubungi pengurus.",
			404,
		);
	}
	const tersimpan = baris.kata_sandi_hash ?? "";
	if (!tersimpan) {
		return tolak(
			"TANPA_KATA_SANDI",
			"Akun ini masuk lewat Google, jadi tidak punya kata sandi untuk diganti. Tetap pakai tombol Google saat masuk.",
		);
	}
	if (!verifyPassword(sandiLama, tersimpan)) {
		return tolak("SANDI_SALAH", "Kata sandi sekarang salah.");
	}
	if (sandiBaru === SANDI_AWAL) {
		return tolak(
			"SANDI_TERLALU_LEMAH",
			"Kata sandi baru tidak boleh sama dengan kata sandi awal.",
		);
	}

	await setKataSandi(email, hashPassword(sandiBaru));
	return NextResponse.json({ data: { ok: true }, error: null });
}
