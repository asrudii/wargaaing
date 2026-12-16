import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehApproveEfektif } from "@/lib/auth/roles";
import { suratDecisionSchema } from "@/lib/schemas/surat";
import {
	InvalidSuratTransitionError,
	putuskanSurat,
	SuratNotFoundError,
} from "@/lib/services/surat";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordPerRt } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * Setujui / tolak / batalkan permohonan surat.
 *
 * Hanya Ketua & Sekretaris (bukan semua pengurus): menyetujui surat berarti
 * menerbitkan dokumen bernomor atas nama RT, dan itu kewenangan yang lebih
 * sempit daripada melihat data. superadmin ikut karena perannya menaungi.
 * Daftar perannya dipusatkan di lib/auth/roles.ts — dipakai juga oleh approval
 * registrasi warga.
 *
 * Tenant dari RECORD, bukan pilihan RT di header:
 * - Pengurus ber-id_rt → RT sendiri.
 * - Superadmin mode "Semua RT" → RT tempat surat itu hidup.
 *
 * rejectIfAggregate sengaja TIDAK dipakai di jalur mutasi-by-id ini — cookie
 * selected_rt superadmin defaultnya kosong, jadi guard itu menolak SETIAP
 * keputusan dengan 422 RT_HARUS_DIPILIH walau suratnya sudah terlihat di
 * antrean "Semua RT". Sama dengan kelas bug verifikasi/[id] (12 Sep).
 */
export async function PATCH(
	req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
	const session = await auth();
	// Sesi mati (401) dipisah dari kewenangan kurang (403 + pesan).
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!bolehApproveEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya Ketua/Sekretaris RT yang bisa memutuskan surat.",
				},
			},
			{ status: 403 },
		);
	}

	let body: unknown;
	try {
		body = await req.json();
	} catch {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Body tidak valid" },
			},
			{ status: 422 },
		);
	}

	const parsed = suratDecisionSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDATION",
					message: parsed.error.issues[0]?.message ?? "Data tidak valid",
				},
			},
			{ status: 422 },
		);
	}

	const { id } = await params;
	try {
		const jalankan = () =>
			putuskanSurat(id, parsed.data, session.user.email ?? "pengurus");

		const row = session.user.idRt
			? await withSessionTenant(req, jalankan)
			: await (async () => {
					const hit = await findRecordPerRt("surat", "id_surat", id);
					if (!hit) throw new SuratNotFoundError("Surat tidak ditemukan.");
					return runWithTenant(hit.tenant, jalankan);
				})();

		return NextResponse.json({
			data: {
				id_surat: row.id_surat,
				status_surat: row.status_surat,
				nomor_surat: row.nomor_surat ?? "",
			},
			error: null,
		});
	} catch (e) {
		if (e instanceof SuratNotFoundError) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND", message: e.message } },
				{ status: 404 },
			);
		}
		if (e instanceof InvalidSuratTransitionError) {
			return NextResponse.json(
				{ data: null, error: { code: "CONFLICT", message: e.message } },
				{ status: 409 },
			);
		}
		console.error("[surat PATCH] gagal:", e);
		return NextResponse.json(
			{
				data: null,
				error: { code: "INTERNAL", message: "Gagal memperbarui surat." },
			},
			{ status: 500 },
		);
	}
}
