import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehFiturWarga } from "@/lib/auth/roles";
import {
	listKontribusiSaya,
	listKontribusiSayaLintasRt,
} from "@/lib/services/donasi";
import { withViewTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * GET /api/v1/donasi/saya — riwayat donasi MILIK AKUN YANG SEDANG LOGIN (§6.4).
 *
 * Kepemilikan ditentukan email SESI, bukan parameter: tidak ada `?email=` yang
 * bisa diketik untuk membaca riwayat orang lain. Bentuk balasannya publik
 * (proyeksiKontribusiPublik), jadi email pemberi tidak pernah ikut terkirim.
 *
 * Mode "Semua RT" (superadmin tanpa pilih RT): dicari di seluruh RT, dengan
 * penyaring email yang sama.
 */
export async function GET(req: Request) {
	const session = await auth();
	if (session?.user.status !== "aktif" || !bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	const email = session.user.email ?? "";
	try {
		const data = await withViewTenant(
			req,
			() => listKontribusiSaya(email),
			() => listKontribusiSayaLintasRt(email),
		);
		return NextResponse.json({ data, error: null });
	} catch (e) {
		console.error("[donasi saya] gagal:", e);
		return NextResponse.json(
			{
				data: null,
				error: { code: "INTERNAL", message: "Terjadi kesalahan." },
			},
			{ status: 500 },
		);
	}
}
