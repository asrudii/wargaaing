import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
	editRt,
	listRtAdminFresh,
	RtDuplicateError,
	RtSheetError,
} from "@/lib/services/rt-admin";

export const runtime = "nodejs";

/**
 * PATCH /api/v1/rt/:id — ubah nama/rw/kelurahan + aktif/nonaktif.
 * `id_rt` & `spreadsheet_id` tidak menerima patch (kunci identitas & lokasi
 * data) — superadmin yang benar-benar perlu mengubahnya edit registry sheet
 * langsung, sengaja tidak diekspos ke UI.
 */
export async function PATCH(
	req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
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
	const { id } = await params;
	// Daftar SEGAR, bukan `listRtAdmin()` yang di-cache: pembacaan cache bisa
	// menyatakan RT tidak ada (404) padahal barisnya sudah ada di spreadsheet —
	// mis. baru ditambah lewat instance lain — dan bisa menyajikan nilai lama.
	const semua = await listRtAdminFresh();
	if (!semua.some((r) => r.id_rt.toLowerCase() === id.trim().toLowerCase())) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "NOT_FOUND", message: "RT tidak ditemukan." },
			},
			{ status: 404 },
		);
	}

	const patchSchema = z.object({
		nama_rt: z.string().min(1, "Nama RT wajib diisi").max(60).optional(),
		rw: z.string().max(10).optional(),
		kelurahan: z.string().max(80).optional(),
		is_aktif: z.boolean().optional(),
	});
	const parsed = patchSchema.safeParse(await req.json().catch(() => null));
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
	if (Object.keys(parsed.data).length === 0) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Tidak ada perubahan." },
			},
			{ status: 422 },
		);
	}

	try {
		// Baris dikembalikan dari daftar SEGAR, bukan `listRtAdmin()` yang
		// di-cache: pembacaan cache bisa menyajikan nilai sebelum edit, jadi RT
		// yang baru saja diubah tampil dengan data lama (laporan 12 Sep).
		await editRt(id, parsed.data);
		// Dibaca ULANG sesudah tulis: `semua` di atas diambil sebelum edit.
		const daftar = await listRtAdminFresh();
		const row = daftar.find(
			(r) => r.id_rt.toLowerCase() === id.trim().toLowerCase(),
		);
		return NextResponse.json({ data: { row, daftar }, error: null });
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
