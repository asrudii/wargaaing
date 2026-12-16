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
import { kontribusiCreateSchema } from "@/lib/schemas/donasi";
import {
	ambilDonasiRwMana,
	catatKontribusiRw,
	daftarKontribusiRw,
} from "@/lib/services/donasi-rw";
import {
	catatKontribusi,
	listKontribusi,
	listKontribusiLintasRt,
} from "@/lib/services/donasi-tulis";
import { withSessionTenant } from "@/lib/tenant/resolve";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * POST /api/v1/donasi/[id]/kontribusi — WARGA menyatakan donasinya (§6.4).
 *
 * Terbuka untuk semua peran yang akunnya aktif; justru inilah jalur tulis
 * utamanya. Tiga hal yang dijaga di sini:
 *  1. `id_rt` TIDAK diambil dari body, melainkan dari sesi — kalau dari klien,
 *     warga RT A bisa menyetor ke kegiatan RT B.
 *  2. Kontribusi selalu lahir `MENUNGGU`. Nominal tidak dipercaya sampai
 *     pengurus memverifikasi mutasi rekening.
 *  3. `dibuat_oleh` diisi email dari sesi, dipakai untuk mencegah pengurus
 *     memverifikasi kontribusinya sendiri.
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
	if (session.user.status !== "aktif") {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "AKUN_BELUM_AKTIF",
					message: "Akunmu belum aktif. Hubungi pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	const body = await bacaBody(req);
	if (body === null) return balasTidakAdaBody();

	const parsed = kontribusiCreateSchema.safeParse(body);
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
		// Kegiatan RW: barisnya di tab global, jadi kontribusinya WAJIB ikut ke
		// sana — kalau lewat withSessionTenant, setoran untuk kegiatan RW akan
		// mendarat di tab kontribusi RT si penyetor (Udi 2026-10-01: RW punya
		// donasi sendiri, dan warga boleh menyetor ke sana).
		const donasiRw = await ambilDonasiRwMana(id);
		if (donasiRw) {
			const row = await catatKontribusiRw(
				id,
				parsed.data,
				session.user.email ?? "warga",
				donasiRw.row.id_rt.slice("rw:".length),
			);
			return NextResponse.json({ data: row, error: null }, { status: 201 });
		}
		const row = await withSessionTenant(req, () =>
			catatKontribusi(id, parsed.data, session.user.email ?? "warga"),
		);
		return NextResponse.json({ data: row, error: null }, { status: 201 });
	} catch (e) {
		return balasErrorDonasi(e, "kontribusi POST");
	}
}

/**
 * GET /api/v1/donasi/[id]/kontribusi — daftar pemberi satu kegiatan.
 *
 * Pengurus melihat kolom penuh (termasuk email). Warga melihat bentuk publik:
 * pemanggil memakai `?publik=1`... tidak — bentuk ditentukan OLEH PERAN, bukan
 * oleh parameter, supaya warga tidak bisa meminta bentuk pengurus.
 */
export async function GET(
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
						"Hanya pengurus RT (ketua/sekretaris) yang bisa melihat daftar lengkap kontribusi RT, dan pengurus RW untuk kegiatan RW.",
				},
			},
			{ status: 403 },
		);
	}

	const { id } = await params;
	try {
		// Kegiatan RW: kontribusinya ada di tab global, bukan tab RT mana pun.
		if (bolehRw && (await ambilDonasiRwMana(id)))
			return NextResponse.json({
				data: await daftarKontribusiRw(id, kodeRw),
				error: null,
			});
		const rows = session.user.idRt
			? await withSessionTenant(req, () =>
					listKontribusi(id, session.user.idRt as string),
				)
			: await listKontribusiLintasRt(id);
		return NextResponse.json({ data: rows, error: null });
	} catch (e) {
		return balasErrorDonasi(e, "kontribusi GET");
	}
}
