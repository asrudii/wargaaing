import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ringkasan } from "@/lib/services/dashboard";
import {
	ALL_SLUG,
	isAggregateMode,
	RW_SLUG,
	selectedTenantSlug,
} from "@/lib/tenant/active";
import { aggregateRingkasan } from "@/lib/tenant/aggregate";
import { withSessionTenant } from "@/lib/tenant/resolve";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/dashboard/ringkasan — tiles (§7.6).
 *
 * Gerbangnya `bolehLihatDataWarga`, BUKAN `pengurusEfektif`. `rw` bukan
 * pengurus RT (PRD §4) dan karena itu tak ada di `PENGURUS`, tapi ia pengawas
 * wilayah dan berhak atas ringkasan (PRD §5). Sebelumnya ia ditolak di sini
 * dengan 403 dan `/dashboard` merender "Ringkasan data hanya tersedia untuk
 * pengurus." — dibuktikan dari produksi: React #441, digest 3472734815, untuk
 * akun `rw` aktif.
 *
 * Predikat ini sudah dipakai /warga, /keluarga, dan /kas-rw; memakainya di sini
 * membuat satu aturan untuk satu peran, bukan dua aturan yang berbeda diam-diam.
 * `rw` tetap wajib `aktif` — aturan peran-efektif berlaku utuh (PRD §3).
 *
 * Cakupannya TIDAK melebar karena perubahan ini: `rw` selalu punya `idRt`
 * (atau jatuh ke cabang superadmin di bawah), jadi ia masuk jalur "RT sendiri"
 * dan tak pernah aggregate.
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
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}

	// Pengurus RT murni (idRt, BUKAN rw): SELALU RT sendiri, tak pernah agregat.
	// `rw` DIKECUALIKAN — ia pengawas wilayah yang boleh memilih RT di
	// wilayahnya lewat switcher, jadi nasibnya ditentukan `resolveSessionTenant`
	// (tenant RT spesifik) atau jalur agregat di bawah (tenant `_rw`).
	const idRt = session.user.idRt;
	if (idRt && session.user.role !== "rw") {
		const data = await withSessionTenant(req, () => ringkasan());
		return NextResponse.json({ data, error: null });
	}

	// Tanpa idRt (atau `rw`) ada peran ber-cakupan-jamak:
	//  - superadmin → seluruh registry (atau RT spesifik bila memilih)
	//  - `rw`       → wilayahnya (atau satu RT di wilayahnya bila memilih)
	//
	// PENTING: `aggregateRingkasan` TIDAK menghormati pilihan satu-RT — ia
	// memanggil `listTenants()` yang selalu mengembalikan SELURUH registry
	// (terbukti empiris: di dalam konteks RT 01 pun hasilnya ['01','02']).
	// Jadi kalau slug RT spesifik dilewatkan agregat, `?rt=01` dan `?rt=02`
	// menghasilkan angka identik dan filter RT tampak tidak bekerja.
	//
	// Karena itu: slug RT spesifik → `ringkasan()` satu-RT. Tenant-nya datang
	// dari `resolveSessionTenant`, yang sudah memvalidasi RT itu ada di wilayah
	// akun (RT di luar wilayah → lempar).
	const slug = await selectedTenantSlug(req);
	const mintaSatuRt = !!slug && slug !== ALL_SLUG && slug !== RW_SLUG;
	if (mintaSatuRt) {
		const data = await withSessionTenant(req, () => ringkasan());
		return NextResponse.json({ data, error: null });
	}

	const agregat = (await isAggregateMode(slug)) || session.user.role === "rw";
	if (agregat) {
		const data = await withSessionTenant(req, () =>
			aggregateRingkasan(ringkasan),
		);
		return NextResponse.json({ data, error: null });
	}
	const data = await withSessionTenant(req, () => ringkasan());
	return NextResponse.json({ data, error: null });
}
