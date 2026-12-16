import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { bolehFiturWarga } from "@/lib/auth/roles";
import { getSuratUntukCetak } from "@/lib/services/surat";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

const schema = z.object({ nomor_tiket: z.string().trim().min(4).max(20) });

/**
 * POST /api/v1/surat/cetak — data lengkap untuk halaman cetak.
 *
 * Kepemilikan diperiksa di service lewat email sesi. Surat orang lain
 * mengembalikan 404 yang sama dengan tiket tidak ada — tidak membocorkan
 * apakah tiket itu benar milik seseorang.
 *
 * Aggregate mode: superadmin "Semua RT" → cari surat di semua RT (warga
 * tetap hanya bisa cetak surat miliknya, jadi aman).
 */
export async function POST(req: Request) {
	const session = await auth();
	if (session?.user.status !== "aktif" || !bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	const parsed = schema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{ data: null, error: { code: "VALIDATION" } },
			{ status: 422 },
		);
	}

	if (session?.user.email) {
		const email = session.user.email;
		const isSuperadmin = session.user.role === "superadmin";
		let row: Awaited<ReturnType<typeof getSuratUntukCetak>>;
		if (isSuperadmin) {
			// Cari di semua RT — surat milik warga tetap aman (cek email pemilik).
			const all = await withViewTenant(
				req,
				() => aggregateFlat("surat"),
				() => aggregateFlat("surat"),
			);
			const tiket = parsed.data.nomor_tiket.trim().toUpperCase();
			const found = all.find(
				(r) =>
					(r.nomor_tiket ?? "").toUpperCase() === tiket &&
					r.status_surat === "DISETUJUI" &&
					(r.email_pemohon ?? "").toLowerCase() === email.toLowerCase(),
			);
			row = found ?? null;
		} else {
			row = await withViewTenant(req, () =>
				getSuratUntukCetak(parsed.data.nomor_tiket, email),
			);
		}
		if (row) {
			// no_hp tidak pernah dikirim ke klien: tidak dipakai di kertas surat.
			const { no_hp: _hp, ...aman } = row;
			return NextResponse.json({ data: aman, error: null });
		}
	}

	return NextResponse.json(
		{
			data: null,
			error: {
				code: "NOT_FOUND",
				message: "Surat tidak ditemukan atau belum disetujui.",
			},
		},
		{ status: 404 },
	);
}
