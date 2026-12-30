import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { umur } from "@/lib/services/dashboard";
import { listWarga } from "@/lib/services/keluarga";
import { selectedTenantSlug } from "@/lib/tenant/active";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";
import {
	bolehLihatDataWarga,
	cakupanWarga,
	rwAkunSesi,
	rwPunyaWilayah,
} from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/warga — list active warga (§5.3.4).
 *
 * Pengurus RT: RT-nya sendiri. Pengurus RW: agregat SEMUA RT di wilayahnya
 * (Udi 2026-09-23 — "rw harus seperti superadmin untuk data-data warga").
 * Superadmin: semua RT.
 *
 * `rw` TIDAK masuk `PENGURUS`, jadi guard di sini memakai `bolehLihatDataWarga`
 * — peran `rw` boleh MELIHAT, tapi tak mewarisi kewenangan tulis pengurus.
 */
export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	if (!bolehLihatDataWarga(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Akun kamu belum disetujui pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	// Cakupan agregat ditentukan PERAN (PRD Role RW §6) — bukan "id_rt kosong".
	// Akun `rw` juga tak punya `id_rt`; dengan pemeriksaan lama ia masuk jalur
	// agregat tanpa penyaring `rw` (PRD §2). Nilai `rw` dari AKUN, tak pernah
	// dari `?rw=` — kalau dari query, RW 03 cukup kirim `?rw=04`.
	// Tiga cabang, sengaja eksplisit.
	//
	// `rw` TIDAK boleh lewat `withViewTenant`: resolver itu menuntut tenant
	// tunggal dari sesi (`resolveSessionTenant`), dan `rw` tak punya `id_rt` →
	// resolver melempar → 500. `aggregateFlat` sudah membungkus tiap RT dengan
	// konteksnya sendiri, jadi ia tak butuh konteks luar.
	//
	// `slug` = pilihan switcher RT (`?rt=` / cookie `selected_rt`). Untuk `rw`
	// ia MEMPERSEMPIT wilayahnya, jadi switcher bisa sama persis dengan
	// superadmin tanpa membuka RT di RW lain.
	const slug = await selectedTenantSlug(req);
	const cakupan = await cakupanWarga(
		session.user.role,
		rwAkunSesi(session.user),
		slug,
	);
	// Dua keadaan berbeda yang sama-sama menghasilkan cakupan kosong:
	// wilayah akun tak terdefinisi (salah konfigurasi → 403) vs switcher memilih
	// RT di luar wilayah (pilihan kosong yang sah). Hanya yang pertama error.
	if (session.user.role === "rw") {
		const wilayah = rwAkunSesi(session.user);
		if (!(await rwPunyaWilayah(wilayah))) {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "RW_TAK_TERDEFINISI",
						message:
							"Wilayah RW akunmu belum terdefinisi. Hubungi pengelola aplikasi.",
					},
				},
				{ status: 403 },
			);
		}
	}
	const agregat =
		session.user.role === "superadmin" || session.user.role === "rw";
	let data: Awaited<ReturnType<typeof listWarga>>;
	if (session.user.role === "rw") {
		data = await aggregateFlat("warga", cakupan);
	} else if (session.user.role === "superadmin") {
		data = await withViewTenant(
			req,
			() => listWarga(),
			() => aggregateFlat("warga", cakupan),
		);
	} else {
		data = await withViewTenant(req, () => listWarga());
	}

	const { searchParams } = new URL(req.url);
	const q = searchParams.get("q")?.trim().toLowerCase();
	const status = searchParams.get("status")?.trim();
	const umurBand = searchParams.get("umur")?.trim();
	const filterRt = searchParams.get("filter_rt")?.trim().toLowerCase();

	// `filter_rt` hanya boleh MEMPERSEMPIT: `data` sudah disaring ke cakupan
	// peran, jadi RT di luar wilayah tak bisa dibuka lewat query.
	if (filterRt && agregat) {
		data = data.filter((r) => r._id_rt === filterRt);
	}
	if (q) {
		data = data.filter((r) =>
			[r.nama_lengkap, r.nik, r.no_kk, r.tempat_lahir].some((v) =>
				(v ?? "").toLowerCase().includes(q),
			),
		);
	}
	if (status) {
		data = data.filter((r) => r.status_verifikasi === status);
	}
	if (umurBand) {
		const now = new Date();
		const band = (a: number) =>
			a <= 5 ? "balita" : a <= 17 ? "anak" : a <= 59 ? "dewasa" : "lansia";
		data = data.filter((r) => {
			const a = umur(r.tanggal_lahir, now);
			return a !== null && band(a) === umurBand;
		});
	}

	return NextResponse.json({ data, error: null });
}
