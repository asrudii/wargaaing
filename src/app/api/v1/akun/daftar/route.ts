import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { daftarAkunSchema } from "@/lib/schemas/akun";
import {
	daftarAkunLokal,
	UsernameDipakaiError,
	usernameDipakai,
} from "@/lib/sheets/users";

export const runtime = "nodejs";

/**
 * POST /api/v1/akun/daftar — daftar akun lokal (username + email + kata sandi).
 *
 * Akun baru SELALU `warga` + `pending`: ia bisa masuk, tapi belum berhak apa
 * pun sampai Ketua RT menyetujui (§6.3). Sama seperti jalur Google — yang
 * berbeda hanya cara membuktikan identitas, bukan hak aksesnya.
 *
 * Rate limit per IP: pendaftaran menulis satu baris ke Sheets, dan kuota tulis
 * proyek ini 60/menit. Tanpa pembatas, satu skrip bisa menghabiskan kuota itu
 * dan warga asli gagal daftar dengan galat yang tidak menjelaskan apa pun.
 */
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60_000;

const tolak = (code: string, message: string, status: number) =>
	NextResponse.json({ data: null, error: { code, message } }, { status });

export async function POST(req: Request) {
	const rl = rateLimit(`daftar:${clientIp(req)}`, RATE_LIMIT, RATE_WINDOW_MS);
	if (!rl.ok) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RATE_LIMITED",
					message: "Terlalu banyak percobaan daftar. Coba lagi nanti.",
				},
			},
			{ status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
		);
	}

	const parsed = daftarAkunSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const { nama, username, email, kata_sandi } = parsed.data;

	// Pesan dibedakan username vs email: keduanya dicek ke baris `users` yang
	// sama, tapi pengguna hanya bisa memperbaiki yang ia ketahui. Username
	// diperiksa di sini untuk membalas 409 ramah, bukan 500 dari service.
	if (await usernameDipakai(username)) {
		return tolak(
			"USERNAME_DIPAKAI",
			"Username sudah dipakai. Pilih yang lain.",
			409,
		);
	}

	try {
		const user = await daftarAkunLokal({
			nama,
			username,
			email,
			kataSandiHash: hashPassword(kata_sandi),
		});
		return NextResponse.json(
			{
				data: {
					email: user.email,
					username: user.username,
					nama: user.nama,
					status: user.status,
				},
				error: null,
			},
			{ status: 201 },
		);
	} catch (e) {
		if (e instanceof UsernameDipakaiError) {
			return tolak("USERNAME_DIPAKAI", e.message, 409);
		}
		throw e;
	}
}
