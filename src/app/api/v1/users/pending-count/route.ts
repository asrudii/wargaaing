import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehApproveEfektif, jangkauanSah } from "@/lib/auth/roles";
import { listUsers } from "@/lib/sheets/users";

export const runtime = "nodejs";

/**
 * GET /api/v1/users/pending-count — # of accounts awaiting approval.
 * Dibuka untuk siapa pun yang boleh menyetujui: Ketua RT yang mengerjakan
 * antreannya, jadi loncengnya harus terlihat olehnya, bukan cuma superadmin.
 */
export async function GET() {
	const session = await auth();
	if (!bolehApproveEfektif(session?.user.role, session?.user.status)) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}
	// Pengurus tanpa id_rt: hitungan di bawah membacanya sebagai "semua RT",
	// jadi badge-nya menghitung pendaftar RT lain. Samakan dengan antreannya.
	if (!jangkauanSah(session?.user.role, session?.user.idRt)) {
		return NextResponse.json(
			{ data: null, error: { code: "RT_BELUM_DIPILIH" } },
			{ status: 403 },
		);
	}
	const users = await listUsers();
	// Sama persis dengan antrean GET /api/v1/registrasi (listRegistrasiPending):
	// pengurus satu RT hanya menghitung pendaftar yang MENGKLAIM RT-nya.
	// Pendaftar tanpa id_rt TIDAK dihitung di RT mana pun — kalau dihitung,
	// loncengnya muncul di semua RT padahal antreannya kosong (ini yang bikin
	// badge "muncul di RT lain"). Pendaftar tak terklaim hanya terlihat oleh
	// pengelola (superadmin tanpa id_rt), di badge maupun antrean.
	const aktorIdRt = session?.user.idRt ?? "";
	const count = users.filter(
		(u) => u.status === "pending" && (!aktorIdRt || u.idRt === aktorIdRt),
	).length;
	return NextResponse.json({ data: { count }, error: null });
}
