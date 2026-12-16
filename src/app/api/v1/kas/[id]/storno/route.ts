import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { kasStornoSchema } from "@/lib/schemas/kas";
import {
	KasNotFoundError,
	KasSudahStornoError,
	koreksiKas,
} from "@/lib/services/kas";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordPerRt } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * POST /api/v1/kas/:id/storno — koreksi transaksi dengan entri balik (§4.1).
 *
 * Tenant dari RECORD, bukan pilihan RT di header: superadmin mode "Semua RT"
 * melihat buku gabungan dan barisnya membawa `_id_rt`, jadi koreksi harus
 * mendarat di spreadsheet RT pemilik baris itu. Pengurus ber-id_rt tetap
 * terkunci ke RT-nya.
 *
 * `rejectIfAggregate` sengaja tidak dipakai di jalur by-id: cookie
 * `selected_rt` defaultnya kosong untuk hampir semua akun, dan guard itu
 * membaca RT kosong sebagai aggregate → menolak SEMUA koreksi (kelas bug
 * 3138d33 di surat/pengaduan).
 */
export async function POST(
	req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya pengurus RT yang bisa mengoreksi kas.",
				},
			},
			{ status: 403 },
		);
	}

	let body: unknown = {};
	try {
		body = await req.json();
	} catch {
		// Body kosong sah: keterangan pengganti opsional (§4.1).
	}
	const parsed = kasStornoSchema.safeParse(body);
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
	const oleh = session.user.email ?? "pengurus";

	try {
		const jalankan = () => koreksiKas(id, parsed.data.keterangan, oleh);
		const hasil = session.user.idRt
			? await withSessionTenant(req, jalankan)
			: await (async () => {
					const hit = await findRecordPerRt("kas", "id_kas", id);
					if (!hit) throw new KasNotFoundError("Transaksi tidak ditemukan.");
					return runWithTenant(hit.tenant, jalankan);
				})();

		return NextResponse.json({
			data: { asli: hasil.asli, balik: hasil.balik },
			error: null,
		});
	} catch (e) {
		if (e instanceof KasNotFoundError) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND", message: e.message } },
				{ status: 404 },
			);
		}
		if (e instanceof KasSudahStornoError) {
			return NextResponse.json(
				{ data: null, error: { code: "CONFLICT", message: e.message } },
				{ status: 409 },
			);
		}
		console.error("[kas storno] gagal:", e);
		return NextResponse.json(
			{
				data: null,
				error: { code: "INTERNAL", message: "Gagal mengoreksi transaksi." },
			},
			{ status: 500 },
		);
	}
}
