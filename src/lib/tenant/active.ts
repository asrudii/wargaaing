import { NextResponse } from "next/server";
import { bolehAgregatSemuaRt } from "@/lib/auth/roles";
import { currentTenantOrNull, type Tenant } from "@/lib/tenant/context";
import { fallbackTenant, findTenant, listTenants } from "@/lib/tenant/registry";

export const ALL_SLUG = "_all";

/**
 * Slug pilihan "seluruh wilayah" untuk pengurus RW.
 *
 * SENGAJA nilai ketiga, bukan memakai `_all`: `_all` berarti "seluruh
 * registry" untuk superadmin, sedangkan `_rw` berarti "seluruh RT di wilayah
 * rw" — batasnya beda, dan menyamakannya membuat penyaring wilayah gampang
 * terlupa di satu call-site.
 */
export const RW_SLUG = "_rw";

export const AGGREGATE_TENANT: Tenant = {
	idRt: ALL_SLUG,
	namaRt: "Semua RT",
	rw: "",
	kelurahan: "",
	spreadsheetId: "",
};

/**
 * Dilempar ketika kode mencoba mengakses spreadsheet tunggal padahal tenant
 * aktif adalah mode "Semua RT" (aggregate). Mode aggregate tidak punya satu
 * spreadsheet — setiap akses data WAJIB melalui aggregateFlat/aggregateRingkasan
 * yang loop semua RT, atau route harus menolak dengan rejectIfAggregate().
 *
 * Sebelum fix ini, activeSpreadsheetId() diam-diam memakai spreadsheet RT
 * pertama — data request "Semua RT" tanpa sadar baca/tulis ke RT yang salah.
 */
export class AggregateModeError extends Error {}

export async function selectedTenantSlug(req?: Request): Promise<string> {
	if (req) {
		try {
			const q = new URL(req.url).searchParams;
			const slug = q.get("rt")?.trim() ?? "";
			if (slug) return slug;
		} catch {}
	}
	try {
		const { cookies } = await import("next/headers");
		return (await cookies()).get("selected_rt")?.value?.trim() ?? "";
	} catch {
		return "";
	}
}

/**
 * Apakah slug ini berarti "banyak RT sekaligus" — yaitu cakupan agregat,
 * bukan satu RT.
 *
 * DUA slug agregat, dan keduanya WAJIB dikenali di sini:
 *   `_all` → seluruh registry (superadmin)
 *   `_rw`  → seluruh RT di wilayah RW pengurus RW
 *
 * Sebelumnya hanya `_all` yang dikenali. Akibatnya `selected_rt=_rw` — cookie
 * yang DITULIS SENDIRI aplikasi ini (lihat api/v1/tenant/select) — jatuh ke
 * jalur satu-RT, `findTenant("_rw")` mengembalikan null, lalu
 * `resolveSessionTenant` MELEMPAR → 500 tanpa body untuk superadmin maupun
 * `rw`. Itu sebabnya bug ini muncul "dari sana sini": tiap call-site harus
 * menambal sendiri, dan yang lupa tambal meledak.
 *
 * Batas `_all` dan `_rw` tetap BEDA dan pembedaan itu tidak hilang di sini —
 * penyaring wilayah untuk `_rw` tetap dikerjakan pemanggil (mis.
 * `cakupanWarga`, `aggregateFlat`), persis seperti sebelumnya. Fungsi ini
 * hanya menjawab "apakah ini cakupan jamak?", bukan "cakupan jamak yang mana".
 */
export async function isAggregateMode(slug?: string): Promise<boolean> {
	const s = slug ?? (await selectedTenantSlug());
	return !s || s === ALL_SLUG || s === RW_SLUG;
}

export async function activeTenant(req?: Request): Promise<Tenant> {
	const t = currentTenantOrNull();
	if (t) return t;

	const daftar = await listTenants();
	if (daftar.length === 0) return fallbackTenant();

	const { auth } = await import("@/lib/auth");
	const session = await auth();
	const idRt = session?.user?.idRt ?? null;
	if (idRt) {
		const tenant = await findTenant(idRt);
		if (!tenant) throw new Error(`RT "${idRt}" tidak ada di registry.`);
		return tenant;
	}

	// Peran eksplisit, bukan "id_rt kosong" (PRD Role RW §6): `rw` juga tak
	// punya id_rt, dan dengan pemeriksaan lama ia mendapat AGGREGATE_TENANT
	// — cakupan seluruh registry, tanpa penyaring `rw` (PRD §2).
	if (bolehAgregatSemuaRt(session?.user?.role)) {
		const slug = await selectedTenantSlug(req);
		if (!slug || slug === ALL_SLUG) return AGGREGATE_TENANT;
		const found = await findTenant(slug);
		if (!found) throw new Error(`RT "${slug}" tidak dikenal.`);
		return found;
	}

	throw new Error(
		"Tenant belum ditentukan: request tanpa sesi ber-id_rt harus dibungkus withPublicTenant(req, ...).",
	);
}

/**
 * Spreadsheet tenant aktif. Melempar AggregateModeError kalau tenant aktif
 * adalah mode "Semua RT" — mode aggregate tidak punya spreadsheet tunggal,
 * dan sebelumnya fallback ke RT pertama diam-diam menyajikan/menulis data
 * RT yang salah.
 *
 * Route yang perlu melayani aggregate (list pengurus, dashboard) wajib cek
 * isAggregateMode() dulu dan pakai aggregateFlat/aggregateRingkasan. Route
 * mutasi wajib pakai rejectIfAggregate() untuk tolak dengan 422 yang jelas.
 */
export async function activeSpreadsheetId(req?: Request): Promise<string> {
	const t = await activeTenant(req);
	if (t.spreadsheetId) return t.spreadsheetId;
	throw new AggregateModeError(
		`Mode "Semua RT" tidak punya spreadsheet tunggal. Gunakan aggregateFlat/aggregateRingkasan atau pilih RT spesifik.`,
	);
}

export async function activeCacheKey(
	key: string,
	req?: Request,
): Promise<string> {
	return `${(await activeTenant(req)).idRt}:${key}`;
}

/**
 * Guard untuk route mutasi: kembalikan response 422 kalau superadmin di mode
 * aggregate, atau null kalau aman untuk lanjut. Mode "Semua RT" tidak punya
 * spreadsheet tunggal — menulis di sana = menulis ke RT yang salah.
 */
export async function rejectIfAggregate(
	req: Request,
	message = "Pilih RT spesifik untuk melakukan aksi ini.",
): Promise<NextResponse | null> {
	if (!(await isAggregateMode(await selectedTenantSlug(req)))) return null;
	return NextResponse.json(
		{ data: null, error: { code: "RT_HARUS_DIPILIH", message } },
		{ status: 422 },
	);
}
