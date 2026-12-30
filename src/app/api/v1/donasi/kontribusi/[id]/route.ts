import { NextResponse } from "next/server";
import {
	bacaBody,
	balasErrorDonasi,
	balasTidakAdaBody,
} from "@/lib/api/donasi-http";
import { auth } from "@/lib/auth";
import { bolehKelolaDonasiEfektif } from "@/lib/auth/roles";
import { kontribusiAksiSchema } from "@/lib/schemas/donasi";
import {
	aksiKontribusiRw,
	ambilKontribusiRwMana,
	penandaRw,
} from "@/lib/services/donasi-rw";
import {
	aksiKontribusi,
	KontribusiNotFoundError,
} from "@/lib/services/donasi-tulis";
import { runWithTenant } from "@/lib/tenant/context";
import { findRecordPerRt } from "@/lib/tenant/record-tenant";
import { withSessionTenant } from "@/lib/tenant/resolve";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * POST /api/v1/donasi/kontribusi/[id] — pengurus memverifikasi, menolak, atau
 * mengoreksi (storno) satu kontribusi (§6.5, §6.7).
 *
 * Dua pengaman ada di service, bukan di sini, supaya tidak bisa dilewati jalur
 * lain: pengurus tidak boleh memverifikasi kontribusinya sendiri, dan hanya
 * baris MENUNGGU yang boleh pindah status.
 *
 * Koreksi TIDAK mengubah baris lama — ia menambah entri balik, jadi uang yang
 * pernah terverifikasi tetap bisa ditelusuri.
 *
 * ⚠️ Akun RW tidak punya `id_rt`, jadi ia TIDAK boleh lewat jalur tenant RT di
 * bawah (bisa menebak tenant). Jalur RW dipisah: kepemilikan dibuktikan lebih
 * dulu lewat `ambilDonasiRwMana(idKontribusi)` — hanya berlaku untuk baris yang
 * memang milik `rw:<kode>` akun itu; selain itu 404, dan donasi RT tetap 403.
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

	const rw = session.user.role === "rw";
	const kodeRw = rw ? rwAkunSesi(session.user) : "";

	if (
		!bolehKelolaDonasiEfektif(session.user.role, session.user.status) &&
		!(rw && !!kodeRw)
	) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message:
						"Hanya ketua, sekretaris, atau pengurus RW yang bisa memverifikasi donasi.",
				},
			},
			{ status: 403 },
		);
	}

	const body = await bacaBody(req);
	if (body === null) return balasTidakAdaBody();

	const parsed = kontribusiAksiSchema.safeParse(body);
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
		const oleh = session.user.email ?? "pengurus";

		if (rw && kodeRw) {
			// Buktikan dulu baris ini MILIK RW ini sebelum menyentuh apa pun.
			// Kontribusi tidak menyimpan kode wilayah, jadi kepemilikan dilacak
			// lewat donasinya (`id_donasi` → `id_rt`), pola yang sama dengan
			// `daftarKontribusiRw`. Pernah salah: guard lama (khusus RT) menolak
			// RW walau donasinya donasi RW sendiri, jadi "Kelola donasi masuk"
			// tak pernah bisa memverifikasi (laporan Udi 2026-10-04).
			const kontribusiRw = await ambilKontribusiRwMana(id);
			if (!kontribusiRw || kontribusiRw.row.id_rt !== penandaRw(kodeRw)) {
				return NextResponse.json(
					{
						data: null,
						error: {
							code: "NOT_FOUND",
							message: "Kontribusi tidak ditemukan.",
						},
					},
					{ status: 404 },
				);
			}
			const hasilRw = await aksiKontribusiRw(id, parsed.data, oleh, kodeRw);
			return NextResponse.json({ data: hasilRw, error: null });
		}

		const jalankan = () => aksiKontribusi(id, parsed.data, oleh);
		// Tenant dari RECORD untuk superadmin mode "Semua RT": kontribusi bisa
		// berasal dari RT mana pun yang terlihat di daftar gabungan.
		const row = session.user.idRt
			? await withSessionTenant(req, jalankan)
			: await (async () => {
					const hit = await findRecordPerRt(
						"donasi_kontribusi",
						"id_kontribusi",
						id,
					);
					if (!hit)
						throw new KontribusiNotFoundError("Kontribusi tidak ditemukan.");
					return runWithTenant(hit.tenant, jalankan);
				})();
		return NextResponse.json({ data: row, error: null });
	} catch (e) {
		return balasErrorDonasi(e, "kontribusi aksi");
	}
}
