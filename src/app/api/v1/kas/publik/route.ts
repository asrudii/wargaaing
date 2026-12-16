import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bacaFilterKas } from "@/lib/schemas/kas";
import { listKas, untukPublik } from "@/lib/services/kas";

export const runtime = "nodejs";

/**
 * GET /api/v1/kas/publik — buku kas RT sendiri untuk WARGA (PRD Kas §6, §7.1).
 *
 * Read-only, tanpa jalur tulis sama sekali. Sengaja endpoint TERPISAH dari
 * `/api/v1/kas` (pengurus): bentuk responsnya beda — jalur ini membuang kolom
 * operasional lewat `untukPublik()`. Menyaring di klien bukan kontrol akses,
 * kolomnya tetap terkirim.
 *
 * Tenant dari SESI (`session.user.idRt`), bukan query/header: warga tak boleh
 * bisa memilih RT lewat parameter. `id_rt` kosong ditolak tegas — tanpa itu
 * `listKas()` jalan tanpa konteks tenant dan melempar (500), dan `!idRt` di
 * jalur agregat terbaca "semua RT" (kelas bug users/route.ts).
 */
export async function GET(req: Request) {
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
					code: "AKUN_TIDAK_AKTIF",
					message: "Akunmu belum aktif. Hubungi pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}
	// WAJIB punya RT sendiri. `jangkauanSah` sengaja MELOLOSKAN superadmin
	// (mereka melihat semua RT lewat jalur pengurus), jadi cek terpisah di sini:
	// tanpa `idRt`, `listKas()` dipanggil tanpa konteks tenant dan melempar.
	//
	// Ini rute warga — superadmin tak punya RT sendiri, jadi memang bukan
	// penggunanya. Superadmin memakai `/api/v1/kas`.
	if (!session.user.idRt) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_BELUM_DIPILIH",
					message: "Akunmu belum terhubung ke RT. Hubungi pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	const filter = bacaFilterKas(new URL(req.url).searchParams);
	// Tanpa `withViewTenant`: warga SELALU RT-nya sendiri. Mode "Semua RT"
	// adalah tampilan pengelola aplikasi, bukan hak warga.
	const data = await listKas(filter);
	return NextResponse.json({
		data: { ...data, rows: untukPublik(data.rows) },
		error: null,
	});
}
