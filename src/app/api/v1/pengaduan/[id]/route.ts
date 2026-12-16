import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { pengaduanUpdateSchema } from "@/lib/schemas/pengaduan";
import {
	InvalidTransitionError,
	TicketNotFoundError,
	updatePengaduan,
} from "@/lib/services/pengaduan";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordPerRt } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * PATCH /api/v1/pengaduan/:id — pengurus ubah status aduan (PRD §5.3).
 * Transisi divalidasi di server: aduan SELESAI/DITOLAK tidak bisa dibuka lagi.
 *
 * Tenant dari RECORD, bukan pilihan RT di header:
 * - Pengurus ber-id_rt → RT sendiri.
 * - Superadmin mode "Semua RT" → RT tempat aduan itu hidup.
 *
 * rejectIfAggregate sengaja TIDAK dipakai di jalur mutasi-by-id ini — cookie
 * selected_rt superadmin defaultnya kosong, jadi guard itu menolak SETIAP
 * aksi dengan 422 RT_HARUS_DIPILIH walau aduannya sudah terlihat di daftar.
 * Sama dengan kelas bug verifikasi/[id] (12 Sep).
 */
export async function PATCH(
	req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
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

	const parsed = pengaduanUpdateSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const { id } = await params;
	try {
		if (session.user.idRt) {
			const row = await withSessionTenant(req, () =>
				updatePengaduan(id, parsed.data, session.user.email),
			);
			return NextResponse.json({ data: row, error: null });
		}

		const hit = await findRecordPerRt("pengaduan", "id_pengaduan", id);
		if (!hit) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "NOT_FOUND", message: "Aduan tidak ditemukan" },
				},
				{ status: 404 },
			);
		}
		const row = await runWithTenant(hit.tenant, () =>
			updatePengaduan(id, parsed.data, session.user.email),
		);
		return NextResponse.json({ data: row, error: null });
	} catch (e) {
		if (e instanceof TicketNotFoundError) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND", message: e.message } },
				{ status: 404 },
			);
		}
		if (e instanceof InvalidTransitionError) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "INVALID_TRANSITION", message: e.message },
				},
				{ status: 409 },
			);
		}
		throw e;
	}
}
