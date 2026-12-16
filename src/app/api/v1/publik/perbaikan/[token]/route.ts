import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { keluargaCreateSchema } from "@/lib/schemas/keluarga";
import {
	ambilDataPerbaikan,
	PerbaikanTidakBerlaku,
	simpanPerbaikan,
} from "@/lib/services/perbaikan";

export const runtime = "nodejs";

/**
 * Tautan perbaikan KK untuk warga tanpa akun (alur #5, laporan 12 Sep).
 *
 * Otorisasi = kepemilikan tautan; lihat perbaikan-token.ts. RT pemilik data
 * ikut di dalam token, jadi route ini tidak butuh `?rt=` dan tidak pernah
 * menebak RT.
 *
 * Token mati sendiri begitu KK tidak lagi berstatus PERLU PERBAIKAN — jadi
 * setelah warga mengirim perbaikan, tautan yang sama tidak bisa dipakai dua
 * kali.
 */

const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60_000;

function batasKecepatan(req: Request) {
	const rl = rateLimit(
		`perbaikan:${clientIp(req)}`,
		RATE_LIMIT,
		RATE_WINDOW_MS,
	);
	if (rl.ok) return null;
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

function tidakBerlaku(e: PerbaikanTidakBerlaku) {
	return NextResponse.json(
		{ data: null, error: { code: "TAUTAN_TIDAK_BERLAKU", message: e.message } },
		{ status: 410 },
	);
}

/** GET — data KK yang perlu diperbaiki (pra-isi form). */
export async function GET(
	req: Request,
	{ params }: { params: Promise<{ token: string }> },
) {
	const dibatasi = batasKecepatan(req);
	if (dibatasi) return dibatasi;

	const { token } = await params;
	try {
		return NextResponse.json({
			data: await ambilDataPerbaikan(token),
			error: null,
		});
	} catch (e) {
		if (e instanceof PerbaikanTidakBerlaku) return tidakBerlaku(e);
		throw e;
	}
}

/** POST — simpan perbaikan, KK kembali ke antrean verifikasi. */
export async function POST(
	req: Request,
	{ params }: { params: Promise<{ token: string }> },
) {
	const dibatasi = batasKecepatan(req);
	if (dibatasi) return dibatasi;

	const parsed = keluargaCreateSchema.safeParse(
		await req.json().catch(() => null),
	);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const { token } = await params;
	try {
		return NextResponse.json({
			data: await simpanPerbaikan(token, parsed.data),
			error: null,
		});
	} catch (e) {
		if (e instanceof PerbaikanTidakBerlaku) return tidakBerlaku(e);
		throw e;
	}
}
