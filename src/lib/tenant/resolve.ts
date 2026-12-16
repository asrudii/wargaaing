import { bolehAgregatSemuaRt } from "@/lib/auth/roles";
import { ALL_SLUG, RW_SLUG, selectedTenantSlug } from "@/lib/tenant/active";
import { runWithTenant, type Tenant } from "@/lib/tenant/context";
import { fallbackTenant, findTenant, listTenants } from "@/lib/tenant/registry";

/**
 * Menentukan RT mana yang dilayani sebuah request, lalu menjalankan handler
 * di dalam konteks tenant itu.
 *
 * Dua sumber, sengaja dipisah:
 * - Route ber-auth  -> dari akun (users.id_rt).
 * - Route publik    -> dari ?rt=<slug>.
 */

/** Ambil slug RT dari query ?rt= (atau ?id_rt=). */
export function slugFromRequest(req: Request): string {
	const q = new URL(req.url).searchParams;
	return (q.get("rt") ?? q.get("id_rt") ?? "").trim();
}

export class TenantTidakDikenal extends Error {}
export class TenantWajibDipilih extends Error {}

/**
 * Untuk route PUBLIK: tenant dari ?rt=.
 */
export async function resolvePublicTenant(req: Request): Promise<Tenant> {
	const daftar = await listTenants();
	if (daftar.length === 0) return fallbackTenant();
	const slug = slugFromRequest(req);
	if (!slug) throw new TenantWajibDipilih("Pilih RT terlebih dahulu.");
	const t = await findTenant(slug);
	if (!t) throw new TenantTidakDikenal(`RT "${slug}" tidak dikenal.`);
	return t;
}

/**
 * Untuk route BER-AUTH:
 * - Akun dengan id_rt → RT tetap.
 * - Pengelola aplikasi (superadmin tanpa id_rt) → ?rt= / cookie selected_rt.
 *   Default "_all" (aggregate).
 * - Akun tanpa id_rt lainnya (mis. `rw`) → lempar. Peran yang menentukan,
 *   bukan ketiadaan id_rt (PRD Role RW §6).
 */
export async function resolveSessionTenant(req?: Request): Promise<Tenant> {
	const daftar = await listTenants();
	if (daftar.length === 0) return fallbackTenant();

	const { auth } = await import("@/lib/auth");
	const session = await auth();
	const idRt = session?.user?.idRt ?? null;

	// `rw` juga punya `idRt` (menunjuk RT asalnya), TAPI ia pengawas wilayah —
	// boleh memilih RT lain di wilayahnya lewat switcher (`?rt=` / cookie).
	// Dulu cabang `if (idRt)` di bawah menangkapnya lebih dulu, sehingga `?rt=`
	// dibuang DIAM-DIAM: `rw` ber-idRt=01 meminta `?rt=02` tetap mendapat RT 01
	// (terbukti: totalKk sama untuk ?rt=01 / ?rt=02 / ?rt=_rw).
	//
	// PRD Role RW §7: pilihan `rw` WAJIB divalidasi terhadap wilayahnya — RT di
	// luar wilayah tidak bocor. `cakupanWarga` sudah melakukan itu; ia
	// mengembalikan daftar tenant (satu RT bila slug spesifik, seluruh wilayah
	// bila slug wilayah/kosong), jadi panjang daftar = sah/tidaknya pilihan.
	if (session?.user?.role === "rw") {
		const { cakupanWarga, rwAkunSesi, idRtDalamRw } = await import(
			"@/lib/tenant/rw"
		);
		const slug = await selectedTenantSlug(req);
		const wilayahAkun = await idRtDalamRw(rwAkunSesi(session.user));
		if (wilayahAkun.length === 0) {
			// Wilayah tak terdefinisi = salah konfigurasi, bukan "lihat semua".
			throw new TenantTidakDikenal(
				"Akun RW belum terhubung ke wilayah mana pun.",
			);
		}
		// Slug wilayah (`_rw`/`_all`/kosong) → rumah tenant = seluruh wilayah
		// (spreadsheetId kosong; aggregateFn yang menyaring). Slug RT spesifik →
		// tenant RT itu, TAPI hanya bila ia benar-benar di wilayah akun.
		if (!slug || slug === ALL_SLUG || slug === RW_SLUG) {
			return {
				idRt: RW_SLUG,
				namaRt: "Semua RT wilayah",
				rw: rwAkunSesi(session.user),
				kelurahan: "",
				spreadsheetId: "",
			};
		}
		const pilih = await cakupanWarga("rw", rwAkunSesi(session.user), slug);
		const t = pilih[0];
		if (t) return t;
		throw new TenantTidakDikenal(
			`RT "${slug}" di luar wilayah akun RW ini.`,
		);
	}

	if (idRt) {
		const t = await findTenant(idRt);
		if (!t) throw new TenantTidakDikenal(`RT "${idRt}" tidak dikenal.`);
		return t;
	}

	if (bolehAgregatSemuaRt(session?.user?.role)) {
		const slug = await selectedTenantSlug(req);
		// Cakupan jamak (`_all` = seluruh registry, `_rw` = seluruh RT di
		// wilayah RW). Keduanya ditandai tenant ber-spreadsheetId kosong;
		// pemanggil (aggregateFlat / aggregateRingkasan / cakupanWarga) yang
		// mengurus penyaringan, jadi di sini TIDAK boleh jatuh ke
		// `findTenant("_rw")` — registry tak punya entri bernama `_rw`, dan
		// null-nya dulu berubah jadi 500 tanpa body.
		if (!slug || slug === ALL_SLUG) {
			return {
				idRt: ALL_SLUG,
				namaRt: "Semua RT",
				rw: "",
				kelurahan: "",
				spreadsheetId: "",
			};
		}
		if (slug === RW_SLUG) {
			return {
				idRt: RW_SLUG,
				namaRt: "Semua RT wilayah",
				rw: "",
				kelurahan: "",
				spreadsheetId: "",
			};
		}
		const t = await findTenant(slug);
		if (!t) throw new TenantTidakDikenal(`RT "${slug}" tidak dikenal.`);
		return t;
	}

	throw new TenantTidakDikenal("Akun belum terhubung ke RT mana pun.");
}

/** Bungkus handler route publik dalam konteks tenant dari ?rt=. */
export async function withPublicTenant<T>(
	req: Request,
	fn: () => Promise<T>,
): Promise<T> {
	return runWithTenant(await resolvePublicTenant(req), fn);
}

/** Bungkus handler route ber-auth dalam konteks tenant dari sesi. */
export async function withSessionTenant<T>(
	reqOrFn: Request | (() => Promise<T>),
	fn?: () => Promise<T>,
): Promise<T> {
	if (typeof reqOrFn === "function") {
		return runWithTenant(await resolveSessionTenant(), reqOrFn);
	}
	return runWithTenant(
		await resolveSessionTenant(reqOrFn),
		fn as () => Promise<T>,
	);
}

/**
 * Helper untuk route READ pengurus: bungkus handler dalam konteks tenant
 * dengan isolasi otomatis.
 *
 * - Pengurus dengan idRt → SELALU RT sendiri, tidak pernah aggregate.
 *   Kalau ?rt= tidak terkirim (client fetch gagal, cache kosong),
 *   tidak jatuh ke aggregate mode yang membaca semua RT.
 * - Pengelola aplikasi (peran eksplisit, bukan "tanpa idRt") → ?rt= / cookie,
 *   boleh aggregate.
 *
 * `aggregateFn` dipanggil HANYA untuk pengelola aplikasi di mode aggregate.
 * `singleFn` dipanggil untuk pengurus atau pengelola yang pilih RT spesifik.
 *
 * Kembalikan hasil langsung — sudah NextResponse.json atau data plain.
 */
export async function withViewTenant<T>(
	req: Request,
	singleFn: () => Promise<T>,
	aggregateFn?: () => Promise<T>,
): Promise<T> {
	const { auth } = await import("@/lib/auth");
	const session = await auth();
	const idRt = session?.user?.idRt ?? null;

	// Pengurus RT murni (idRt, BUKAN rw): selalu RT sendiri, tak pernah agregat.
	// `rw` DIKECUALIKAN — ia pengawas wilayah yang boleh memilih RT di
	// wilayahnya (lihat catatan di bawah). Tanpa pengecualian ini, `rw` ber-idRt
	// masuk `singleFn` DULU, padahal `resolveSessionTenant` bisa memberinya
	// tenant cakupan wilayah (`_rw`, spreadsheetId kosong) → AggregateModeError
	// → 500. Ini penyebab /surat 500 untuk rw+idRt tanpa `?rt=`.
	if (idRt && session?.user?.role !== "rw") {
		return runWithTenant(await resolveSessionTenant(req), singleFn);
	}

	// Siapa yang boleh masuk jalur agregat ditentukan PERAN, bukan "id_rt
	// kosong" (PRD Role RW §6). DUA peran ber-cakupan-jamak:
	//   superadmin → seluruh registry
	//   `rw`       → RT di wilayahnya (penyaring ada di aggregateFn sendiri)
	//
	// Keduanya WAJIB masuk `aggregateFn`, bukan `singleFn`. `singleFn` membaca
	// SATU spreadsheet; tenant rumah `rw` ber-spreadsheetId kosong, jadi
	// `singleFn` melempar AggregateModeError → 500 di SETIAP route (surat,
	// warga, keluarga, …). Komentar lama di sini menjanjikan "`rw` jatuh ke
	// singleFn, dan resolveSessionTenant melempar — fail-closed"; janji itu
	// batal begitu resolveSessionTenant memberi `rw` tenant cakupan wilayah
	// (bukan melempar), dan rebutannya berubah jadi 500 berantai.
	const slug = await selectedTenantSlug(req);
	const agregat =
		bolehAgregatSemuaRt(session?.user?.role) ||
		session?.user?.role === "rw";
	if (agregat) {
		const { isAggregateMode } = await import("@/lib/tenant/active");
		if ((await isAggregateMode(slug)) || session?.user?.role === "rw") {
			if (aggregateFn) {
				return runWithTenant(await resolveSessionTenant(req), aggregateFn);
			}
		}
	}
	return runWithTenant(await resolveSessionTenant(req), singleFn);
}
