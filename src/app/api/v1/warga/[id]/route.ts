import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { wargaUpdateSchema } from "@/lib/schemas/keluarga";
import {
	type getWarga,
	getWargaFresh,
	listWargaFresh,
	updateWarga,
} from "@/lib/services/keluarga";
import { ConflictError, NotFoundError } from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { runWithTenant } from "@/lib/tenant/context";
import { findTenant } from "@/lib/tenant/registry";
import { withSessionTenant, withViewTenant } from "@/lib/tenant/resolve";

/**
 * PATCH /api/v1/warga/:id — edit editable warga fields (§6.2).
 * Requires `If-Match: <diperbarui_pada>`; a stale token → 409 (§8).
 * Owner (member of the linked KK) or pengurus.
 *
 * Tenant untuk menulis = RT milik RECORD (bukan pilihan superadmin):
 * record existing ditulis ke spreadsheet tempat ia hidup.
 * rejectIfAggregate sengaja TIDAK dipakai di jalur edit-by-id.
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

	const { id } = await params;

	// Di mode aggregate (superadmin), RT pemilik warga dicari lintas-RT
	// untuk owner-check — lookup ini sekaligus memberi RT tujuan tulis.
	const isSuperadmin = session.user.role === "superadmin";
	let current: Awaited<ReturnType<typeof getWarga>>;
	let recordRt: string | null = null;
	if (isSuperadmin) {
		const all = await withViewTenant(
			req,
			() => aggregateFlat("warga"),
			() => aggregateFlat("warga"),
		);
		current = all.find((r) => r.id_warga === id) ?? null;
		// _id_rt diset aggregateFlat per baris — RT milik record ini.
		recordRt = current?._id_rt ?? null;
	} else {
		// Fresh read — token If-Match form edit; lihat getKeluargaByIdFresh (§8).
		current = await withViewTenant(req, () => getWargaFresh(id));
	}

	if (!current) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND" } },
			{ status: 404 },
		);
	}
	if (
		!pengurusEfektif(session.user.role, session.user.status) &&
		session.user.idKeluargaTerkait !== current.id_keluarga
	) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}

	const ifMatch = req.headers.get("x-expected-version");
	if (!ifMatch) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "PRECONDITION_REQUIRED",
					message: "Header x-expected-version wajib (token diperbarui_pada).",
				},
			},
			{ status: 428 },
		);
	}

	const parsed = wargaUpdateSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	try {
		// Pengurus dengan id_rt tetap: tenant selalu RT-nya sendiri (regresi
		// nol). Superadmin: RT dari RECORD (bukan pilihan di header).
		// Daftar segar dibaca sesudah tulis, di konteks tenant yang sama: klien
		// memakainya untuk mengisi cache react-query langsung, sehingga edit
		// warga tampil tanpa refresh (laporan 12 Sep).
		if (session.user.idRt) {
			const hasil = await withSessionTenant(req, async () => ({
				row: await updateWarga(id, parsed.data, session.user.email, ifMatch),
				daftar: await listWargaFresh(),
			}));
			return NextResponse.json({ data: hasil, error: null });
		}

		if (!recordRt) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND" } },
				{ status: 404 },
			);
		}
		const tenant = await findTenant(recordRt);
		if (!tenant) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND" } },
				{ status: 404 },
			);
		}
		const hasil = await runWithTenant(tenant, async () => ({
			row: await updateWarga(id, parsed.data, session.user.email, ifMatch),
			daftar: await listWargaFresh(),
		}));
		return NextResponse.json({ data: hasil, error: null });
	} catch (e) {
		if (e instanceof ConflictError) {
			return NextResponse.json(
				{ data: null, error: { code: "CONFLICT", message: e.message } },
				{ status: 409 },
			);
		}
		if (e instanceof NotFoundError) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND" } },
				{ status: 404 },
			);
		}
		throw e;
	}
}
