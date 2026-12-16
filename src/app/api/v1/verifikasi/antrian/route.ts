import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { listKeluarga } from "@/lib/services/keluarga";
import { perluDitindak } from "@/lib/services/status";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";

/**
 * GET /api/v1/verifikasi/antrian — KK awaiting verification (§7.4).
 *
 * Aggregate mode: superadmin "Semua RT" → gabung antrian dari semua RT.
 */
export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}
	const all =
		session.user.role === "superadmin"
			? await withViewTenant(
					req,
					() => listKeluarga(),
					() => aggregateFlat("keluarga"),
				)
			: await withViewTenant(req, () => listKeluarga());
	// Cakupan sama dengan tab register: MENUNGGU + PERLU PERBAIKAN.
	const data = all.filter((k) => perluDitindak(k.status_verifikasi));
	return NextResponse.json({ data, error: null });
}
