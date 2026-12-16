import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
	listRtAdmin,
	listRtAdminFresh,
	RtDuplicateError,
	RtSheetError,
	tambahRt,
} from "@/lib/services/rt-admin";
import { idRtDalamRw, rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET  /api/v1/rt   — daftar RT. Superadmin: semua. Pengurus RW: hanya RT di
 *                     wilayahnya, READ-ONLY (PRD Role RW §7).
 * POST /api/v1/rt   — daftarkan RT baru (registry + struktur tab di sheet baru).
 *                     Superadmin saja; RW mengawasi, bukan mengelola.
 */
export async function GET() {
	const session = await auth();
	const role = session?.user.role;
	if (role !== "superadmin" && role !== "rw") {
		return NextResponse.json(
			{
				data: null,
				error: { code: "FORBIDDEN", message: "Hanya superadmin." },
			},
			{ status: 403 },
		);
	}
	if (session?.user.status !== "aktif") {
		return NextResponse.json(
			{
				data: null,
				error: { code: "AKUN_TIDAK_AKTIF", message: "Akunmu belum aktif." },
			},
			{ status: 403 },
		);
	}
	const data = await listRtAdmin();
	if (role === "superadmin") {
		return NextResponse.json({ data, error: null });
	}
	// Pengurus RW: saring ke wilayahnya. Nilai `rw` dari AKUN, bukan query.
	// Daftar kosong = fail-closed, bukan "lihat semua".
	const cakupan = await idRtDalamRw(rwAkunSesi(session.user));
	if (cakupan.length === 0) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RW_TAK_TERDEFINISI",
					message: "Wilayah RW akunmu belum terdefinisi. Hubungi pengelola.",
				},
			},
			{ status: 403 },
		);
	}
	return NextResponse.json({
		data: data.filter((r) => cakupan.includes(r.id_rt)),
		error: null,
	});
}

const postSchema = z.object({
	id_rt: z.string().min(1, "ID RT wajib diisi").max(10),
	nama_rt: z.string().min(1, "Nama RT wajib diisi").max(60),
	rw: z.string().max(10).default(""),
	kelurahan: z.string().max(80).default(""),
	spreadsheet_id: z.string().min(10, "Spreadsheet ID wajib diisi").max(120),
});

export async function POST(req: Request) {
	const session = await auth();
	if (session?.user.role !== "superadmin") {
		return NextResponse.json(
			{
				data: null,
				error: { code: "FORBIDDEN", message: "Hanya superadmin." },
			},
			{ status: 403 },
		);
	}
	const parsed = postSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDATION",
					message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
				},
			},
			{ status: 422 },
		);
	}
	try {
		// Daftar segar ikut dikirim supaya RT yang baru dibuat langsung tampil
		// tanpa refetch — lihat catatan cache di listRtAdminFresh.
		const row = await tambahRt(parsed.data);
		return NextResponse.json(
			{ data: { row, daftar: await listRtAdminFresh() }, error: null },
			{ status: 201 },
		);
	} catch (e) {
		if (e instanceof RtDuplicateError || e instanceof RtSheetError) {
			return NextResponse.json(
				{ data: null, error: { code: "CONFLICT", message: e.message } },
				{ status: 409 },
			);
		}
		throw e;
	}
}
