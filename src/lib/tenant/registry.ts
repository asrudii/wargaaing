import { cached, invalidate } from "@/lib/cache";
import { env } from "@/lib/config";
import { sheetsClient } from "@/lib/sheets/client";
import { denganRetryKuota } from "@/lib/sheets/retry-sheets";
import { runWithTenant, type Tenant } from "@/lib/tenant/context";

/**
 * Daftar RT yang memakai aplikasi ini — satu spreadsheet "registry" milik
 * pengelola, berisi tab `rt` dengan kolom:
 *
 *   id_rt | nama_rt | rw | kelurahan | spreadsheet_id | is_aktif
 *
 * Dibaca langsung (bukan lewat lib/sheets/repo) supaya tidak melewati
 * SPREADSHEET_ID() — registry BUKAN milik tenant mana pun, dan memakai repo
 * di sini akan jadi siklus: repo butuh tenant, tenant butuh registry.
 *
 * ponytail: cache 60 s (TTL cache.ts), tanpa refresh latar.
 * add when: daftar RT berubah lebih sering dari sekali per menit (tidak akan).
 */

const TAB = "rt";
// Pemilik key ini hanya modul ini. DULU bernama "__registry_rt" dan
// bentrok dengan rt-admin.ts yang memakai key sama untuk bentuk data BEDA
// (snake_case rows vs Tenant camelCase) - tabrakan cache bikin listTenants()
// menyajikan rows snake_case selama TTL: t.idRt undefined -> id_rt hilang
// dari /publik/rt, switcher & filter RT superadmin kosong.
const CACHE_KEY = "__registry_tenants";

export function registrySpreadsheetId(): string {
	// Registry terpisah dari data RT. Kalau belum diset, pakai spreadsheet
	// utama: satu RT yang sudah jalan tetap hidup tanpa konfigurasi baru.
	return process.env.REGISTRY_SPREADSHEET_ID?.trim() || env.spreadsheetId();
}

/**
 * Jalankan `fn` dengan spreadsheet REGISTRY sebagai target, bukan spreadsheet
 * tenant. Dipakai tabel yang memang global — `users`.
 *
 * Kenapa users global: untuk tahu RT sebuah akun kita harus membaca barisnya
 * dulu, dan itu terjadi di callback login SEBELUM tenant diketahui. Kalau users
 * disimpan per-RT, login jadi ayam-dan-telur. Satu tabel users dengan kolom
 * id_rt memutus itu — dan sekalian mencegah satu email terdaftar di dua RT.
 */
export function runWithRegistry<T>(fn: () => T): T {
	return runWithTenant(
		{
			idRt: "__registry",
			namaRt: "",
			rw: "",
			kelurahan: "",
			spreadsheetId: registrySpreadsheetId(),
		},
		fn,
	);
}

async function readRegistry(): Promise<Tenant[]> {
	// Registry dibaca lewat client Sheets langsung (bukan repo.readGrid), jadi
	// retry kuotanya harus dipasang sendiri di sini.
	const res = await denganRetryKuota(async () =>
		sheetsClient().spreadsheets.values.get({
			spreadsheetId: registrySpreadsheetId(),
			range: TAB,
			valueRenderOption: "UNFORMATTED_VALUE",
			dateTimeRenderOption: "FORMATTED_STRING",
		}),
	);
	const grid = (res.data.values as string[][]) ?? [];
	const [headers = [], ...body] = grid;
	const col = (name: string) => headers.indexOf(name);
	const iId = col("id_rt");
	const iNama = col("nama_rt");
	const iRw = col("rw");
	const iKel = col("kelurahan");
	const iSheet = col("spreadsheet_id");
	const iAktif = col("is_aktif");
	if (iId === -1 || iSheet === -1) {
		throw new Error(
			`Registry "${TAB}" wajib punya kolom id_rt & spreadsheet_id`,
		);
	}
	const cell = (r: string[], i: number) =>
		i === -1 || r[i] == null ? "" : String(r[i]).trim();

	return body
		.map((r) => ({
			idRt: cell(r, iId),
			namaRt: cell(r, iNama),
			rw: cell(r, iRw),
			kelurahan: cell(r, iKel),
			spreadsheetId: cell(r, iSheet),
			isAktif: iAktif === -1 || cell(r, iAktif).toUpperCase() !== "FALSE",
		}))
		.filter((t) => t.idRt && t.spreadsheetId && t.isAktif)
		.map(({ isAktif: _drop, ...t }) => t);
}

/** Semua RT aktif, cache-served. */
/**
 * Buang cache daftar tenant supaya pembacaan berikutnya segar.
 *
 * Dipanggil rt-admin sesudah menambah/mengubah RT: tanpa ini dropdown RT
 * (`/tenant/selected`, `/publik/rt`) menyajikan snapshot 60 detik yang belum
 * memuat RT baru — RT-nya tidak bisa dipilih walau sudah terdaftar. Key cache
 * milik modul ini, jadi pemanggil tidak perlu tahu namanya.
 */
export function invalidateTenants(): void {
	invalidate(CACHE_KEY);
}

export async function listTenants(): Promise<Tenant[]> {
	// runWithRegistry WAJIB di luar `cached`: kunci cache disusun dari tenant
	// aktif, dan menentukan tenant aktif memanggil listTenants() — tanpa konteks
	// registry di sini, `cached` → activeTenant() → listTenants() → `cached`
	// berulang sampai stack habis. Menyetel tenant registri dulu memutus siklus.
	// Registry kosong/tab belum ada = mode satu RT. Jangan bikin app mati.
	try {
		return await runWithRegistry(() => cached(CACHE_KEY, readRegistry));
	} catch (err) {
		// Registry benar-benar kosong atau tabnya belum dibuat: Sheets membalas
		// 400 "Unable to parse range". Itu mode satu RT yang sah — app harus
		// tetap jalan.
		if (registryKosong(err)) return [];
		// Selain itu baca GAGAL (kuota habis, jaringan, kolom wajib hilang).
		// Dulu semuanya dikembalikan sebagai [] dan itu menyesatkan: di mode
		// "Semua RT" aggregateFlat ikut balas [] sehingga warga melihat daftar
		// kosong seolah tak ada data. Teruskan errornya supaya UI jujur.
		throw err;
	}
}

/**
 * Registry belum ada / tabnya kosong — bukan kegagalan.
 * Sheets membalas 400 "Unable to parse range: rt" untuk tab yang tak ada.
 */
export function registryKosong(err: unknown): boolean {
	const e = err as { code?: number | string; message?: string } | null;
	if (!e) return false;
	if (Number(e.code) !== 400) return false;
	return /unable to parse range/i.test(String(e.message ?? ""));
}

/** Tenant berdasarkan slug, atau null kalau tak dikenal/nonaktif. */
export async function findTenant(idRt: string): Promise<Tenant | null> {
	const slug = idRt.trim().toLowerCase();
	if (!slug) return null;
	const all = await listTenants();
	return all.find((t) => t.idRt.toLowerCase() === slug) ?? null;
}

/**
 * Tenant untuk mode satu RT (registry belum dipakai): identitas dari env,
 * spreadsheet dari env. Supaya route publik tetap jalan tanpa ?rt=.
 */
export function fallbackTenant(): Tenant {
	return {
		idRt: process.env.NEXT_PUBLIC_RT || "default",
		namaRt: process.env.NEXT_PUBLIC_RT || "",
		rw: process.env.NEXT_PUBLIC_RW || "",
		kelurahan: process.env.NEXT_PUBLIC_KELURAHAN || "",
		spreadsheetId: env.spreadsheetId(),
	};
}
