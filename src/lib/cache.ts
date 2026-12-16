/**
 * Snapshot cache dua lapis, TTL 60 s (§8). Seluruh dataset muat di memori
 * (~800 warga), jadi satu pembacaan melayani list/search/dashboard sampai basi.
 * Server-side only.
 *
 * Lapis 1 — Map di memori proses. Ini yang sudah ada sejak awal dan
 * perilakunya TIDAK berubah sedikit pun.
 *
 * Lapis 2 — Data Cache Next.js (`unstable_cache`). Alasannya: di Vercel tiap
 * request bisa jatuh ke instance serverless yang berbeda dan instance itu
 * mati-hidup terus, sehingga Map lapis 1 nyaris selalu meleset di produksi —
 * praktis tiap request menembak Sheets API langsung, lalu kena kuota 60
 * baca/menit dan gagal sesekali. Data Cache dibagi antar-instance, jadi
 * cache-nya benar-benar kena. Ia bawaan platform: tanpa layanan tambahan,
 * tanpa kredensial, tanpa biaya.
 *
 * Aturan yang menjaga ini tidak jadi sumber bug baru:
 *  1. Di luar runtime Next (skrip, vitest) impor `next/cache` gagal dan lapis
 *     2 sekadar absen — perilakunya kembali persis seperti versi lama.
 *  2. Kegagalan lapis 2 tidak pernah jadi galat pengguna: yang gagal jatuh ke
 *     `loader()`. Hanya galat DARI loader (Sheets) yang naik, karena itu
 *     memang harus terlihat.
 *  3. `invalidate()` tetap SINKRON, dan sesudahnya kunci itu ditandai "kotor"
 *     sehingga lapis 2 DILEWATI sementara — tanpa ini, baca-setelah-tulis di
 *     request yang sama bisa menarik kembali nilai basi yang penandaannya
 *     belum menyebar.
 *
 * Batas yang relevan (docs Vercel): satu entri maksimum 2 MB — yang lebih
 * besar sekadar tidak di-cache, bukan galat. Di plan Hobby seluruh project
 * dalam satu team berbagi satu cache dengan eviction LRU, dan `production`
 * selalu terpisah dari `preview`.
 *
 * ponytail: per-key TTL, tanpa background refresh atau SWR.
 * add when: dataset tak lagi muat sekali baca (tidak akan, di skala RT).
 */

import { activeCacheKey } from "@/lib/tenant/active";

const TTL_MS = 60_000;
const TTL_DETIK = 60;

/**
 * Selama jendela ini setelah `invalidate(key)`, lapis 2 dilewati untuk kunci
 * itu. Menutup baca-setelah-tulis: `invalidate` sinkron sedangkan
 * `revalidateTag` menandai basi secara asinkron (Vercel menyebarkannya ke
 * semua region dalam ~300 ms), jadi membaca lapis 2 tepat sesudahnya bisa
 * mengembalikan nilai yang baru saja dibuang. Lebih lama dari cukup untuk satu
 * request.
 */
const KOTOR_MS = 15_000;

type Entry = { at: number; value: unknown };
const store = new Map<string, Entry>();

/** Kunci logis → kapan terakhir dibatalkan. Lihat `KOTOR_MS`. */
const kotor = new Map<string, number>();
let semuaKotorSampai = 0;

function sedangKotor(key: string): boolean {
	if (Date.now() < semuaKotorSampai) return true;
	const at = kotor.get(key);
	return at != null && Date.now() - at < KOTOR_MS;
}

/**
 * `next/cache` dimuat malas dan hasilnya diingat. Modul ini juga dipakai di
 * luar runtime Next (skrip `npm run ...`, vitest); di sana impornya gagal dan
 * lapis 2 sekadar tidak ada — bukan galat.
 */
let modulNext: typeof import("next/cache") | null | undefined;

async function nextCache(): Promise<typeof import("next/cache") | null> {
	if (modulNext !== undefined) return modulNext;
	try {
		modulNext = await import("next/cache");
	} catch {
		modulNext = null;
	}
	return modulNext;
}

/**
 * Jalankan `loader` lewat Data Cache Next.js.
 *
 * `unstable_cache` memakai `keyParts` sebagai identitas — `k` sudah memuat
 * prefix tenant, jadi RT lain tak pernah berbagi entri. Tag-nya kunci LOGIS
 * (tanpa prefix RT) supaya satu `revalidateTag("warga")` menjatuhkan entri
 * semua RT sekaligus, persis seperti `invalidate` di lapis 1.
 *
 * Catatan Next 16: `unstable_cache` memang ditandai deprecated demi direktif
 * `"use cache"`, tapi direktif itu menuntut `cacheComponents` menyala — itu
 * mengubah cara SELURUH app dirender. `unstable_cache` tetap memakai Data
 * Cache di 16, jadi ini jalur yang benar sampai migrasi itu dilakukan sengaja.
 */
async function lewatDataCache<T>(
	k: string,
	tag: string,
	loader: () => Promise<T>,
): Promise<T> {
	const m = await nextCache();
	if (!m) return loader();

	// Penanda ini yang membedakan DUA jenis kegagalan yang tampak sama dari
	// luar. `unstable_cache` melempar `Invariant: incrementalCache missing`
	// ketika dipanggil di luar konteks request yang punya incremental cache —
	// dan lemparan itu terjadi saat fungsi bungkusnya DIJALANKAN, bukan saat
	// dibuat. Tanpa pembedaan ini, satu-satunya pilihan adalah menelan semua
	// galat (kegagalan Sheets jadi tak terlihat) atau meneruskan semua galat
	// (ketiadaan Data Cache jadi 500).
	let loaderJalan = false;
	const dibungkus = async () => {
		loaderJalan = true;
		return loader();
	};

	try {
		return await m.unstable_cache(dibungkus, [k], {
			revalidate: TTL_DETIK,
			tags: [tag],
		})();
	} catch (e) {
		// Loader sempat jalan → galatnya milik loader (Sheets). Itu harus
		// terlihat, dan mengulanginya cuma membebani sumber yang sudah gagal.
		if (loaderJalan) throw e;
		// Loader belum tersentuh → Data Cache yang tidak tersedia di konteks
		// ini. Jalankan apa adanya, persis seperti sebelum ada lapis 2.
		return loader();
	}
}

/** Return cached value or run loader and cache it. */
export async function cached<T>(
	key: string,
	loader: () => Promise<T>,
): Promise<T> {
	const k = await activeCacheKey(key);
	const hit = store.get(k);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;

	// Kunci yang baru dibatalkan melewati lapis 2 sepenuhnya — lihat
	// `KOTOR_MS`. Tanpa ini, baca tepat setelah tulis bisa menarik kembali
	// nilai yang penandaan basinya belum menyebar.
	const value = sedangKotor(key)
		? await loader()
		: await lewatDataCache(k, key, loader);

	store.set(k, { at: Date.now(), value });
	return value;
}

/**
 * Drop one logical key (or all) after a write so the next read is fresh.
 *
 * Sengaja TETAP sinkron: pemanggil memakai `invalidate(TAB)` tanpa await, dan
 * kalau fungsi ini async penghapusannya tertunda ke microtask berikutnya —
 * pembacaan setelah tulis bisa menyajikan data basi. Karena tenant aktif tak
 * bisa dibaca tanpa await, kunci dihapus untuk SEMUA tenant (`*:key`). Efeknya
 * cuma satu pembacaan ulang di RT lain; benar lebih penting daripada hemat.
 *
 * Lapis 2 mengikuti aturan yang sama, tapi penandaan basinya TIDAK bisa
 * sinkron. Karena itu kuncinya ditandai kotor lebih dulu — sinkron — dan
 * selama jendela itu `cached` melewati Data Cache sepenuhnya. Jadi urutan
 * "tulis → invalidate → baca" tetap membaca dari sumbernya, bukan dari nilai
 * basi yang pembatalannya belum menyebar.
 */
/**
 * Pendengar pembatalan. Cache yang punya penyimpanan sendiri (mis.
 * `aggregate.ts` dengan Map in-process karena `unstable_cache` tidak kompatibel
 * dengan AsyncLocalStorage tenant) mendaftar di sini supaya ikut dibersihkan
 * setiap `invalidate()` — tanpa menyentuh 40+ pemanggil `invalidate` yang sudah
 * ada. Tanpa ini, "catat kas → baca /kas/rw" bisa menyajikan data basi sampai
 * TTL habis.
 */
const pendengarBatal = new Set<(key?: string) => void>();

/** Daftarkan pembersih tambahan. Dipanggil sekali saat modul dimuat. */
export function onInvalidate(fn: (key?: string) => void): void {
	pendengarBatal.add(fn);
}

export function invalidate(key?: string): void {
	if (!key) {
		store.clear();
		semuaKotorSampai = Date.now() + KOTOR_MS;
	} else {
		const suffix = `:${key}`;
		for (const k of store.keys()) {
			if (k === key || k.endsWith(suffix)) store.delete(k);
		}
		kotor.set(key, Date.now());
		batalkanTag(key);
	}
	// Selalu diberitahu, termasuk pembatalan menyeluruh (key undefined).
	for (const fn of pendengarBatal) {
		try {
			fn(key);
		} catch {
			// Pembersih tambahan tidak boleh menggagalkan penulisan yang sudah
			// berhasil — sama semangatnya dengan `batalkanTag` di atas.
		}
	}
}

/**
 * Jatuhkan entri lapis 2 bertag ini, di semua RT sekaligus.
 *
 * `revalidateTag` melempar kalau dipanggil di luar konteks yang didukung
 * (skrip, cron, sebagian jalur render). Itu TIDAK boleh menggagalkan penulisan
 * yang baru saja berhasil — lapis 1 sudah dibersihkan dan penanda kotor sudah
 * dipasang, jadi kegagalan di sini paling jauh berarti entri lapis 2 hidup
 * sampai TTL 60 detiknya habis.
 */
function batalkanTag(key: string): void {
	void (async () => {
		try {
			const m = await nextCache();
			// Argumen kedua wajib sejak Next 16: profil masa berlaku.
			// `{ expire: 0 }` = kedaluwarsa seketika, yaitu pembuangan sungguhan.
			// `updateTag` yang setara TIDAK dipakai — ia hanya sah di dalam
			// Server Action, sedangkan `invalidate` dipanggil dari service di
			// balik route handler.
			m?.revalidateTag(key, { expire: 0 });
		} catch {
			// sengaja diabaikan — lihat alasan di atas.
		}
	})();
}
