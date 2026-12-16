import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cekPengaduan } from "@/lib/services/pengaduan";
import { publicRoute } from "@/lib/tenant/public-route";

export const runtime = "nodejs";

const schema = z.object({
	nomor_tiket: z.string().trim().min(6, "Nomor tiket tidak valid"),
});

/**
 * POST /api/v1/publik/cek-pengaduan — warga cek status pakai nomor tiket.
 *
 * Tiket = kredensial ringan, jadi endpoint ini DIBATASI (beda dari cek-kk):
 * tanpa limit, tiket 4 karakter acak bisa ditebak dengan brute force sampai
 * ketemu aduan orang lain. 10 percobaan / 5 menit per IP.
 * Payload tidak pernah memuat nama/HP pelapor (§5.1).
 */
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 5 * 60_000;

export async function POST(req: Request) {
	const rl = rateLimit(
		`cek-pengaduan:${clientIp(req)}`,
		RATE_LIMIT,
		RATE_WINDOW_MS,
	);
	if (!rl.ok) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RATE_LIMITED",
					message: "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.",
				},
			},
			{ status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
		);
	}

	const parsed = schema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Nomor tiket tidak valid." },
			},
			{ status: 422 },
		);
	}

	return publicRoute(req, async () => {
		const found = await cekPengaduan(parsed.data.nomor_tiket);
		return NextResponse.json({
			data: found ? { found: true, ...found } : { found: false },
			error: null,
		});
	});
}
