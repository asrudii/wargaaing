import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { listSurat } from "@/lib/services/surat";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/surat — antrean permohonan surat untuk pengurus.
 * Pengurus only. Tidak pernah publik.
 *
 * Aggregate mode: superadmin "Semua RT" → gabung surat dari semua RT.
 *
 * `rw` BOLEH LIHAT (PRD Role RW §5 & baris 167/214: "agregat dashboard/kas/
 * keluarga/warga/surat | disaring `rw`"). Ia BUKAN pengurus RT (PRD §4), jadi
 * gerbangnya `bolehLihatDataWarga` — predikat yang sudah punya cabang khusus
 * `rw` — bukan `pengurusEfektif` yang menolaknya dengan 403. Sebelumnya `rw`
 * menerima "Akun kamu belum disetujui pengurus RT." padahal wilayahnya sah.
 */
export async function GET(req: Request) {
	const session = await auth();
	// Sesi mati (401) dipisah dari kewenangan kurang (403 + pesan): guard
	// gabungan membuat sesi basi tampak "dilarang" (lihat referensi 10 Sep).
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	// Pengurus RT lewat `pengurusEfektif`; `rw` lewat `bolehLihatDataWarga`
	// (lihat/pengawas wilayah, read-only). Bukan RW → tetap aturan pengurus.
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
	// `rw` dan superadmin sama-sama cakupan-jamak → agregat (disaring wilayah
	// oleh aggregateFlat, yang membaca listTenants() ter-scope tenant aktif).
	const agregat =
		session.user.role === "superadmin" || session.user.role === "rw";
	const rows = agregat
		? await withViewTenant(
				req,
				() => listSurat(),
				() => aggregateFlat("surat"),
			)
		: await withViewTenant(req, () => listSurat());
	return NextResponse.json({ data: rows, error: null });
}
