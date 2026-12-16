import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Tenant aktif untuk satu request, dibawa lewat AsyncLocalStorage.
 *
 * Kenapa ALS dan bukan argumen: semua akses Sheets sudah lewat lib/sheets/repo,
 * dan repo dipakai 12 berkas. Menambah parameter `tenant` ke tiap fungsi berarti
 * mengubah setiap pemanggil — dan satu pemanggil yang lupa diubah TIDAK gagal
 * kompilasi kalau parameternya opsional, ia diam-diam menulis ke spreadsheet
 * yang salah. ALS membuat lupa itu mustahil: di luar konteks, SPREADSHEET_ID()
 * jatuh ke env (satu RT) dan tidak pernah menebak tenant.
 *
 * Server-side only (node:async_hooks).
 */

export type Tenant = {
	/** Slug stabil, dipakai di ?rt= dan kolom users.id_rt. */
	idRt: string;
	namaRt: string;
	rw: string;
	kelurahan: string;
	spreadsheetId: string;
};

const als = new AsyncLocalStorage<Tenant>();

/** Jalankan `fn` dengan tenant aktif. Nilai balik diteruskan apa adanya. */
export function runWithTenant<T>(tenant: Tenant, fn: () => T): T {
	return als.run(tenant, fn);
}

/** Tenant aktif, atau null di luar konteks (skrip CLI, mode satu RT). */
export function currentTenantOrNull(): Tenant | null {
	return als.getStore() ?? null;
}

/**
 * Tenant aktif; melempar kalau tidak ada. Dipakai kode yang memang WAJIB
 * tahu RT mana — lebih baik 500 yang jelas daripada menulis ke RT salah.
 */
export function currentTenant(): Tenant {
	const t = als.getStore();
	if (!t) throw new Error("Tenant belum diset untuk request ini");
	return t;
}

/**
 * Prefix kunci cache. cache.ts dipakai bersama semua tenant, jadi kunci polos
 * seperti "warga" akan menyajikan data RT lain selama TTL 60 detik.
 */
export function tenantCacheKey(key: string): string {
	const t = als.getStore();
	return t ? `${t.idRt}:${key}` : key;
}
