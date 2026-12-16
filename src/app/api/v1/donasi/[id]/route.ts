import { NextResponse } from "next/server";
import {
	bacaBody,
	balasErrorDonasi,
	balasTidakAdaBody,
} from "@/lib/api/donasi-http";
import { auth } from "@/lib/auth";
import {
	bolehKelolaDonasiEfektif,
	bolehKelolaDonasiRw,
} from "@/lib/auth/roles";
import { donasiUpdateSchema } from "@/lib/schemas/donasi";
import { ubahDonasiRw } from "@/lib/services/donasi-rw";
import { DonasiNotFoundError, ubahDonasi } from "@/lib/services/donasi-tulis";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordPerRt } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * PATCH /api/v1/donasi/[id] — pengurus mengubah kegiatan (§6.1) atau
 * membuka/menutupnya (kolom `status`).
 *
 * `id_rt` dari sesi, bukan body. Kegiatan RT lain → 404, bukan 403.
 * Optimistic lock wajib: klien mengirim `diperbarui_pada` yang dilihatnya, dan
 * tulis ditolak 409 kalau baris sudah berubah.
 *
 * Tenant dari RECORD saat superadmin di mode "Semua RT": cookie `selected_rt`
 * defaultnya kosong, jadi `withSessionTenant` melempar AggregateModeError dan
 * SETIAP perubahan donasi ditolak 422 walau barisnya sudah terlihat di daftar
 * (kelas bug yang sama dengan kas/pengaduan/surat). Pengurus ber-id_rt tetap
 * terkunci ke RT-nya.
 */
export async function PATCH(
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
	const rw = session.user.role === "rw";
	const kodeRw = rw ? rwAkunSesi(session.user) : "";
	const bolehRw =
		rw &&
		bolehKelolaDonasiRw(session.user.role, session.user.status) &&
		!!kodeRw;
	if (
		!bolehKelolaDonasiEfektif(session.user.role, session.user.status) &&
		!bolehRw
	) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message:
						"Hanya pengurus RT (ketua/sekretaris) yang bisa mengubah donasi RT, dan pengurus RW untuk kegiatan donasi RW.",
				},
			},
			{ status: 403 },
		);
	}

	const body = await bacaBody(req);
	if (body === null) return balasTidakAdaBody();

	const parsed = donasiUpdateSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDATION",
					message: parsed.error.issues[0]?.message ?? "Data tidak valid",
					issues: parsed.error.issues,
				},
			},
			{ status: 422 },
		);
	}

	const { id } = await params;
	try {
		// Donasi MILIK RW: tab global, kunci `rw:<kode>` (Udi 2026-10-01).
		if (bolehRw) {
			const row = await ubahDonasiRw(id, parsed.data, kodeRw);
			return NextResponse.json({ data: row, error: null });
		}
		const jalankan = () =>
			ubahDonasi(id, parsed.data, session.user.idRt as string);
		const row = session.user.idRt
			? await withSessionTenant(req, jalankan)
			: await (async () => {
					const hit = await findRecordPerRt("donasi", "id_donasi", id);
					if (!hit) throw new DonasiNotFoundError("Donasi tidak ditemukan.");
					return runWithTenant(hit.tenant, jalankan);
				})();
		return NextResponse.json({ data: row, error: null });
	} catch (e) {
		return balasErrorDonasi(e, "PATCH");
	}
}
