import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { verifikasiSurat } from "@/lib/services/surat";
import { publicRoute } from "@/lib/tenant/public-route";

export const runtime = "nodejs";

/**
 * Verifikasi keaslian surat lewat kode 8 karakter dari QR (PRD §4.5).
 * PUBLIK tanpa autentikasi — QR harus bisa dipindai petugas kelurahan/bank.
 * Payload sengaja minim: tanpa NIK, alamat, no HP, atau keperluan.
 */
export async function GET(
	req: Request,
	{ params }: { params: Promise<{ kode: string }> },
) {
	const ip = clientIp(req);
	// 8 karakter dari alfabet 31 huruf = ~8.5e11 kombinasi; limit ini menutup
	// enumerasi massal tanpa mengganggu pemindaian normal.
	if (!rateLimit(`verifikasi:${ip}`, 20, 5 * 60_000).ok) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RATE_LIMITED",
					message: "Terlalu banyak percobaan. Coba lagi nanti.",
				},
			},
			{ status: 429 },
		);
	}

	const { kode } = await params;
	return publicRoute(req, async () => {
		const hasil = await verifikasiSurat(kode);
		return NextResponse.json({ data: hasil, error: null });
	});
}
