import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { listKeluargaFresh } from "@/lib/services/keluarga";
import {
	buatTokenPerbaikan,
	tautanPerbaikan,
} from "@/lib/services/perbaikan-token";
import {
	InvalidTransitionError,
	mintaPerbaikan,
	verifikasi,
} from "@/lib/services/verifikasi";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordAcrossTenants } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";

const bodySchema = z.discriminatedUnion("aksi", [
	z.object({ aksi: z.literal("verifikasi") }),
	z.object({ aksi: z.literal("perbaikan"), catatan: z.string().min(1) }),
]);

/**
 * POST /api/v1/verifikasi/:id — approve or request changes (§7.4).
 *
 * RT untuk menulis diambil dari RT MILIK RECORD, bukan dari pilihan RT
 * superadmin di header — pola yang sama dengan edit/hapus KK by-id. Sebelumnya
 * route ini memakai rejectIfAggregate, sehingga superadmin dengan cookie
 * selected_rt=_all (mode "Semua RT") selalu mendapat 422 RT_HARUS_DIPILIH dan
 * KK tidak pernah bisa disetujui dari tab verifikasi (laporan 12 Sep, REGRESI).
 *
 * Pengurus ber-id_rt tetap terkunci ke RT-nya sendiri lewat withSessionTenant.
 */
export async function POST(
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

	const parsed = bodySchema.safeParse(await req.json());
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

	// Tautan perbaikan dikembalikan ke pengurus supaya bisa diteruskan ke warga
	// (WhatsApp). Warga tidak punya akun, jadi tautan bertanda tangan itulah
	// otorisasinya.
	// `daftar` = daftar KK segar sesudah transisi, dibaca di konteks tenant
	// yang sama. Klien memakainya untuk mengisi cache langsung, sehingga KK
	// yang barusan disetujui hilang dari antrean tanpa refresh (laporan 12 Sep).
	const jalankan = async (actorEmail: string, idRt: string) => {
		if (parsed.data.aksi === "verifikasi") {
			await verifikasi(id, actorEmail);
			return NextResponse.json({
				data: { ok: true, tautan: null, daftar: await listKeluargaFresh() },
				error: null,
			});
		}
		await mintaPerbaikan(id, parsed.data.catatan, actorEmail);
		return NextResponse.json({
			data: {
				ok: true,
				tautan: tautanPerbaikan(
					new URL(req.url).origin,
					buatTokenPerbaikan(idRt, id),
				),
				daftar: await listKeluargaFresh(),
			},
			error: null,
		});
	};

	try {
		// Pengurus ber-id_rt: selalu RT sendiri.
		if (session.user.idRt) {
			return await withSessionTenant(req, () =>
				jalankan(session.user.email, session.user.idRt ?? ""),
			);
		}

		// Superadmin: RT dari record, bukan dari pilihan RT di header.
		const di = await findRecordAcrossTenants("keluarga", "id_keluarga", id);
		if (!di) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "NOT_FOUND", message: "KK tidak ditemukan." },
				},
				{ status: 404 },
			);
		}
		return await runWithTenant(di.tenant, () =>
			jalankan(session.user.email, di.tenant.idRt),
		);
	} catch (e) {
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
