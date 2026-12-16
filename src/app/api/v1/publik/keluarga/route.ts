import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { keluargaCreateSchema } from "@/lib/schemas/keluarga";
import { createKeluarga, DuplicateError } from "@/lib/services/keluarga";
import { publicRoute } from "@/lib/tenant/public-route";

export const runtime = "nodejs";

/**
 * POST /api/v1/publik/keluarga — public self-service KK submission (§7.3).
 * No auth. Always lands as MENUNGGU VERIFIKASI (byPengurus=false) so a
 * pengurus must review before it counts. The submitter is recorded as
 * "publik:<kontak>" for traceability (email_kk or no_telepon_kk if given).
 *
 * Anti-spam (layered, no deps):
 *  - IP rate limit: 5 submissions / 10 min (blunts burst floods).
 *  - Honeypot field `_hp`: humans never fill it; bots that autofill are dropped.
 *  - Min-dwell: a form filled in under 3s is almost certainly a bot.
 * All three are silent 2xx/4xx to avoid teaching a bot what tripped it.
 */
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60_000;
const MIN_DWELL_MS = 3_000;

export async function POST(req: Request) {
	const ip = clientIp(req);
	const rl = rateLimit(`daftar-kk:${ip}`, RATE_LIMIT, RATE_WINDOW_MS);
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

	// Body rusak/kosong/`null` harus jadi 422, bukan 500. `req.json()` melempar
	// untuk body non-JSON, dan `null` lolos parse tapi bikin `raw._hp` meledak.
	const raw = (await req.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	if (!raw || typeof raw !== "object") {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Data tidak valid." },
			},
			{ status: 422 },
		);
	}

	// Honeypot: a hidden field no human sees. Any value = bot. Pretend success
	// (201) so the bot thinks it worked and doesn't retry with a new strategy.
	if (typeof raw._hp === "string" && raw._hp.trim() !== "") {
		return NextResponse.json(
			{ data: { id_keluarga: "" }, error: null },
			{
				status: 201,
			},
		);
	}

	// Min-dwell: `_t` is the epoch-ms the form opened. Too fast = bot.
	const openedAt = Number(raw._t);
	if (Number.isFinite(openedAt) && Date.now() - openedAt < MIN_DWELL_MS) {
		return NextResponse.json(
			{ data: { id_keluarga: "" }, error: null },
			{
				status: 201,
			},
		);
	}

	const parsed = keluargaCreateSchema.safeParse(raw);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const kontak = parsed.data.email_kk || parsed.data.no_telepon_kk || "anonim";
	const actor = `publik:${kontak}`;

	return publicRoute(req, async () => {
		try {
			const result = await createKeluarga(parsed.data, actor, false);
			return NextResponse.json({ data: result, error: null }, { status: 201 });
		} catch (e) {
			if (e instanceof DuplicateError) {
				return NextResponse.json(
					{ data: null, error: { code: "DUPLICATE", message: e.message } },
					{ status: 409 },
				);
			}
			throw e;
		}
	});
}
