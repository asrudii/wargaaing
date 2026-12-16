import { NextResponse } from "next/server";
import { listTenants } from "@/lib/tenant/registry";

export const runtime = "nodejs";

/**
 * GET /api/v1/publik/rt — daftar RT untuk pemilih di form publik.
 *
 * Tanpa auth: warga harus bisa memilih RT-nya SEBELUM punya akun. Payload
 * sengaja cuma identitas wilayah (slug + nama + RW + kelurahan) — tidak ada
 * spreadsheet_id, karena itu detail internal yang tak perlu sampai ke browser.
 */
export async function GET() {
	const daftar = await listTenants();
	return NextResponse.json({
		data: daftar.map((t) => ({
			id_rt: t.idRt,
			nama_rt: t.namaRt,
			rw: t.rw,
			kelurahan: t.kelurahan,
		})),
		error: null,
	});
}
