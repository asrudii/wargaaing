import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehFiturWarga, pengurusEfektif } from "@/lib/auth/roles";
import { keluargaUpdateSchema } from "@/lib/schemas/keluarga";
import {
	deleteKeluarga,
	getKeluargaByIdFresh,
	listKeluargaFresh,
	updateKeluarga,
} from "@/lib/services/keluarga";
import { ConflictError, NotFoundError } from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordAcrossTenants } from "@/lib/tenant/record-tenant";
import { withSessionTenant, withViewTenant } from "@/lib/tenant/resolve";

/**
 * GET /api/v1/keluarga/:id — one KK (§5.3.4).
 * Pengurus see any KK; a warga sees only their own linked KK (§4).
 *
 * Aggregate mode: superadmin "Semua RT" → cari di semua RT. KK yang dicari
 * bisa milik RT mana pun, jadi scan aggregate, bukan spreadsheet RT pertama.
 */
export async function GET(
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

	// `rw`: tak punya id_rt (withViewTenant di bawah melempar → 500) dan tak
	// punya idKeluargaTerkait, jadi tak ada KK yang boleh ia baca.
	if (!bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}

	const { id } = await params;
	const isSuperadmin = session.user.role === "superadmin";

	let row: Awaited<ReturnType<typeof getKeluargaByIdFresh>>;
	if (isSuperadmin) {
		// Cari di semua RT — aggregateFlat sudah set _id_rt per baris.
		const all = await withViewTenant(
			req,
			() => aggregateFlat("keluarga"),
			() => aggregateFlat("keluarga"),
		);
		row =
			all.find((r) => r.id_keluarga === id && r.is_aktif !== "FALSE") ?? null;
	} else {
		// Fresh read — versi ini jadi token If-Match form edit; cache 60 s
		// bisa menyajikan versi basi → 409 palsu (§8).
		row = await withViewTenant(req, () => getKeluargaByIdFresh(id));
	}

	if (!row) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND" } },
			{ status: 404 },
		);
	}

	// Non-pengurus may only read the KK they're linked to (§4 access matrix).
	if (
		!pengurusEfektif(session.user.role, session.user.status) &&
		session.user.idKeluargaTerkait !== id
	) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}

	return NextResponse.json({ data: row, error: null });
}

/**
 * PATCH /api/v1/keluarga/:id — edit editable KK fields (§6.1).
 * Requires `If-Match: <diperbarui_pada>`; a stale token → 409 (§8).
 * Owner (linked warga) or pengurus.
 *
 * Tenant untuk menulis diambil dari RT MILIK RECORD (bukan pilihan
 * superadmin di header): edit record existing = menulis ke spreadsheet
 * tempat record itu hidup. rejectIfAggregate sengaja TIDAK dipakai di
 * jalur edit-by-id — superadmin "Semua RT" harus bisa langsung edit tanpa
 * memilih RT dulu. (Pilihan RT tetap wajib untuk CREATE — POST /keluarga.)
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

	// Owner or pengurus (§5.3.4 access table).
	if (
		!pengurusEfektif(session.user.role, session.user.status) &&
		session.user.idKeluargaTerkait !== id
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

	const parsed = keluargaUpdateSchema.safeParse(await req.json());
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
		// nol). Superadmin: RT diambil dari record (lookup lintas-RT).
		// Daftar segar dibaca DI DALAM konteks tenant yang sama, sesudah tulis,
		// supaya klien tidak perlu refetch lewat instance serverless lain yang
		// cache 60 detiknya belum tentu bersih (laporan 12 Sep).
		if (session.user.idRt) {
			const hasil = await withSessionTenant(req, async () => ({
				row: await updateKeluarga(id, parsed.data, session.user.email, ifMatch),
				daftar: await listKeluargaFresh(),
			}));
			return NextResponse.json({ data: hasil, error: null });
		}

		// EDIT existing → RT dari record, bukan dari pilihan superadmin.
		const hit = await findRecordAcrossTenants("keluarga", "id_keluarga", id);
		if (!hit) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND" } },
				{ status: 404 },
			);
		}
		const hasil = await runWithTenant(hit.tenant, async () => ({
			row: await updateKeluarga(id, parsed.data, session.user.email, ifMatch),
			daftar: await listKeluargaFresh(),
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

/**
 * DELETE /api/v1/keluarga/:id — soft-delete a KK + all its members (§8).
 * Pengurus-only. Requires `If-Match: <diperbarui_pada>`; stale token → 409.
 *
 * Tenant untuk menulis = RT milik RECORD (bukan pilihan superadmin).
 * rejectIfAggregate sengaja TIDAK dipakai di jalur hapus-by-id; pilihan RT
 * tetap wajib untuk CREATE.
 */
export async function DELETE(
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

	const { id } = await params;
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

	try {
		// `*` = wildcard (KK belum pernah diedit → diperbarui_pada kosong):
		// hapus tanpa cek versi, asal barisnya ada.
		// Pengurus dengan id_rt tetap: tenant selalu RT-nya sendiri.
		if (session.user.idRt) {
			const daftar = await withSessionTenant(req, async () => {
				await deleteKeluarga(
					id,
					session.user.email,
					ifMatch === "*" ? undefined : ifMatch,
				);
				return listKeluargaFresh();
			});
			return NextResponse.json({ data: { ok: true, daftar }, error: null });
		}

		// DELETE existing → RT dari record, bukan dari pilihan superadmin.
		const hit = await findRecordAcrossTenants("keluarga", "id_keluarga", id);
		if (!hit) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND" } },
				{ status: 404 },
			);
		}
		const daftar = await runWithTenant(hit.tenant, async () => {
			await deleteKeluarga(
				id,
				session.user.email,
				ifMatch === "*" ? undefined : ifMatch,
			);
			return listKeluargaFresh();
		});
		return NextResponse.json({ data: { ok: true, daftar }, error: null });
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
