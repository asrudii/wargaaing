import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getAll } from "@/lib/sheets/repo";
import { publicRoute } from "@/lib/tenant/public-route";

export const runtime = "nodejs";

const schema = z.object({ no_kk: z.string().regex(/^\d{16}$/) });

/**
 * POST /api/v1/publik/cek-kk — public status lookup by KK number.
 * Returns ONLY the verification status + a note (never personal data), so a
 * warga can check whether their submission was verified without an account.
 *
 * Multi-tenant: RT dari `?rt=`. Karena RT bisa dipilih bebas, endpoint ini
 * dibatasi per IP dan TIDAK lagi mengirim nama kepala keluarga — kalau tidak,
 * satu nomor KK bisa diputar ke semua RT untuk memetakan warga.
 */
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 5 * 60_000;

export async function POST(req: Request) {
	const rl = rateLimit(`cek-kk:${clientIp(req)}`, RATE_LIMIT, RATE_WINDOW_MS);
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
				error: {
					code: "VALIDATION",
					message: "No. KK tidak valid (16 digit).",
				},
			},
			{ status: 422 },
		);
	}

	return publicRoute(req, async () => {
		const all = await getAll("keluarga");
		const kk = all.find(
			(r) => r.no_kk === parsed.data.no_kk && r.is_aktif !== "FALSE",
		);
		if (!kk) {
			return NextResponse.json({ data: { found: false }, error: null });
		}

		return NextResponse.json({
			data: {
				found: true,
				status_verifikasi: kk.status_verifikasi,
				catatan_verifikasi:
					kk.status_verifikasi === "PERLU PERBAIKAN"
						? kk.catatan_verifikasi || ""
						: "",
			},
			error: null,
		});
	});
}
