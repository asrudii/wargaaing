import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehFiturWarga } from "@/lib/auth/roles";
import { listSuratMilik, type SuratPublik } from "@/lib/services/surat";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * GET /api/v1/surat/saya — permohonan milik akun yang sedang login.
 *
 * Aggregate mode: superadmin "Semua RT" → cari surat milik akun di semua RT.
 * Warga tetap hanya melihat surat miliknya sendiri (filter email).
 */
export async function GET(req: Request) {
	const session = await auth();
	if (session?.user.status !== "aktif" || !bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	const isSuperadmin = session.user.role === "superadmin";
	let data: SuratPublik[];
	if (isSuperadmin) {
		// Cari di semua RT, filter milik akun.
		const all = await withViewTenant(
			req,
			() => aggregateFlat("surat"),
			() => aggregateFlat("surat"),
		);
		const email = session.user.email.toLowerCase();
		data = all
			.filter((r) => (r.email_pemohon ?? "").toLowerCase() === email)
			.sort((a, b) => (b.dibuat_pada || "").localeCompare(a.dibuat_pada || ""))
			.map((r) => ({
				nomor_tiket: r.nomor_tiket,
				jenis_surat: r.jenis_surat,
				status_surat: r.status_surat,
				nomor_surat: r.nomor_surat || "",
				kode_verifikasi: r.kode_verifikasi || "",
				nama_pemohon: r.nama_pemohon,
				keperluan: r.keperluan,
				catatan_pengurus: r.catatan_pengurus || "",
				dibuat_pada: r.dibuat_pada,
				tanggal_terbit: r.tanggal_terbit || "",
			}));
	} else {
		data = await withViewTenant(req, () => listSuratMilik(session.user.email));
	}
	return NextResponse.json({ data, error: null });
}
