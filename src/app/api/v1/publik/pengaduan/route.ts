import { after, NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { pengaduanCreateSchema } from "@/lib/schemas/pengaduan";
import { dorong, pesanAduanBaru } from "@/lib/services/dorong";
import { createPengaduan } from "@/lib/services/pengaduan";
import { publicRoute } from "@/lib/tenant/public-route";

export const runtime = "nodejs";

/**
 * POST /api/v1/publik/pengaduan — warga kirim aduan tanpa akun (PRD §5).
 *
 * Aduan TIDAK pernah tampil publik: respons hanya berisi nomor tiket.
 * Anti-abuse mengikuti pola /publik/keluarga yang sudah terbukti:
 *  - rate limit per IP
 *  - honeypot `_hp` (manusia tak pernah mengisinya)
 *  - min-dwell `_t` (form terkirim < 3s = bot)
 * Ketiganya membalas seolah sukses supaya bot tidak belajar apa yang memicu.
 */
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 10 * 60_000;
const MIN_DWELL_MS = 3_000;

/** Balasan palsu untuk bot: bentuknya sama, tiketnya kosong. */
const fakeOk = () =>
	NextResponse.json(
		{ data: { nomor_tiket: "" }, error: null },
		{ status: 201 },
	);

export async function POST(req: Request) {
	const ip = clientIp(req);
	const rl = rateLimit(`pengaduan:${ip}`, RATE_LIMIT, RATE_WINDOW_MS);
	if (!rl.ok) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RATE_LIMITED",
					message: "Terlalu banyak aduan terkirim. Coba lagi nanti.",
				},
			},
			{ status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
		);
	}

	const raw = (await req.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	if (!raw) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Data tidak valid." },
			},
			{ status: 422 },
		);
	}

	if (typeof raw._hp === "string" && raw._hp.trim() !== "") return fakeOk();

	const openedAt = Number(raw._t);
	if (Number.isFinite(openedAt) && Date.now() - openedAt < MIN_DWELL_MS) {
		return fakeOk();
	}

	const parsed = pengaduanCreateSchema.safeParse(raw);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	return publicRoute(req, async () => {
		const result = await createPengaduan(parsed.data);
		// Aduan sering mendesak (kebocoran air, keamanan), jadi pengurus ditowel
		// tanpa menunggu ada yang membuka dashboard.
		after(() =>
			dorong(
				pesanAduanBaru({
					kategori: parsed.data.kategori,
					urgensi: parsed.data.urgensi,
					lokasi: parsed.data.lokasi,
					tiket: result.nomor_tiket,
				}),
			),
		);
		return NextResponse.json({ data: result, error: null }, { status: 201 });
	});
}
