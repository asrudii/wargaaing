import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { listPengaduan } from "@/lib/services/pengaduan";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/pengaduan — antrean aduan untuk pengurus.
 *
 * `rw` BOLEH LIHAT, disaring ke wilayahnya (PRD Role RW baris 211: modul yang
 * wajib `rw`-aware — "dashboard, kas, keluarga, warga, surat, pengaduan").
 * Gerbangnya `bolehLihatDataWarga` (punya cabang khusus `rw`), bukan
 * `pengurusEfektif` yang menolaknya dengan 403.
 *
 * Aggregate mode: superadmin "Semua RT" / `rw` wilayahnya → aggregateFlat,
 * yang membaca listTenants() ter-scope tenant aktif (penyaring `rw`).
 */
export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	const boleh =
		session.user.role === "rw"
			? bolehLihatDataWarga(session.user.role, session.user.status)
			: pengurusEfektif(session.user.role, session.user.status);
	if (!boleh) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Akun kamu belum disetujui pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}
	const agregat =
		session.user.role === "superadmin" || session.user.role === "rw";
	const data = agregat
		? await withViewTenant(
				req,
				() => listPengaduan(),
				() => aggregateFlat("pengaduan"),
			)
		: await withViewTenant(req, () => listPengaduan());
	return NextResponse.json({ data, error: null });
}
