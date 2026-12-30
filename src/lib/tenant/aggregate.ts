import { onInvalidate } from "@/lib/cache";
import type { Row } from "@/lib/sheets/repo";
import { getAll, getAllOpsional } from "@/lib/sheets/repo";
import { runWithTenant } from "@/lib/tenant/context";
import { listTenants } from "@/lib/tenant/registry";

/**
 * Cache hasil `aggregateFlat` per-tab, HANYA di memori proses.
 *
 * Kenapa bukan `cached()` dari lib/cache.ts (yang punya lapis Data Cache
 * `unstable_cache`): `unstable_cache` menjalankan loader di luar jangkauan
 * AsyncLocalStorage milik request. Di Vercel itu membuat `als.getStore()` null
 * di dalam loader — bahkan ketika `runWithTenant` dipasang di dalamnya — lalu
 * `SPREADSHEET_ID()` melempar "Tenant belum ditentukan" dan endpoint jadi 500.
 * Di `next start` lokal lapis itu absen sehingga ALS utuh dan endpoint tampak
 * sehat: lokal hijau, produksi merah. Sudah dicoba tiga varian
 * (nesting di luar loader, ALS di dalam loader, serialisasi) — semuanya gagal
 * dengan galat yang sama.
 *
 * Map in-process tidak menyeberangi boundary apa pun, jadi konteks tenant selalu
 * utuh. Batasnya: di Vercel tiap instance punya Map sendiri dan instance
 * berganti sering, jadi hit-rate-nya lebih rendah daripada Data Cache — tetapi
 * setiap muat halaman tetap satu pembacaan, dan klien memanggil endpoint yang
 * sama berkali-kali dalam satu sesi panas. Yang penting: ini TIDAK PERNAH
 * menghasilkan 500, sedangkan lapis Data Cache melakukannya.
 *
 * TTL 60 s, sejalan dengan cache.ts (§8).
 */
const TTL_AGG_MS = 60_000;
const aggStore = new Map<string, { at: number; value: Row[] }>();

/** Buang cache agregat. Dipakai tes dan pendaftaran di bawah. */
export function invalidateAgregat(tab?: string): void {
	if (!tab) {
		aggStore.clear();
		return;
	}
	for (const k of [...aggStore.keys()]) {
		if (k.startsWith(`aggregate:${tab}:`)) aggStore.delete(k);
	}
}

// Ikut dibersihkan setiap `invalidate()` dari lib/cache.ts — termasuk yang
// dipanggil setelah tulis kas/warga/keluarga. Tanpa ini "catat kas lalu muat
// /kas-rw" menyajikan data basi sampai TTL 60 detik habis, karena cache ini
// tidak hidup di dalam `cached()`, jadi tidak dibersihkan olehnya.
onInvalidate(invalidateAgregat);

/**
 * Loop semua spreadsheet RT dan gabung hasil flat (data warga, KK, surat, dll).
 * Tambah kolom `_id_rt` dan `_nama_rt` ke tiap baris supaya UI tahu asalnya.
 * Melempar kalau hanya 1 RT → skip loop.
 *
 * `opsional` untuk tab yang SAH belum ada (kas/iuran lahir dari aplikasi lewat
 * `pastikanTab` saat pencatatan pertama) — tanpa itu mode "Semua RT" balas 500
 * hanya karena belum ada yang pernah mencatat. Tab WAJIB sengaja tetap tegas:
 * tab yang seharusnya ada tapi hilang itu anomali dan harus berisik.
 */
export async function aggregateFlat(
	tab: string,
	daftarRt?: Awaited<ReturnType<typeof listTenants>>,
	opsional = false,
): Promise<Row[]> {
	const baca = opsional ? getAllOpsional : getAll;
	const rt = daftarRt ?? (await listTenants());
	if (rt.length <= 1) {
		// Cuma 1 RT → tanpa prefix (hemat, fallback tenant_id biar nggak nge-break
		// UI yang pakai `findBy` kolom langsung).
		const t = rt[0];
		if (!t) return [];
		const rows = await runWithTenant(t, () => baca(tab));
		// Jalur 1 RT ikut disaring — konsisten dengan jalur agregat di bawah.
		return rows.filter((r) => r.is_aktif !== "FALSE");
	}

	// Kunci memuat daftar RT yang dibaca (sorted) supaya cakupan berbeda —
	// superadmin = semua RT, `rw` = wilayahnya, satu RT = tunggal — tidak
	// saling menimpa nilai di cache.
	const kunci = `aggregate:${tab}:${opsional ? "opt" : "wajib"}:${rt
		.map((t) => t.idRt)
		.sort()
		.join(",")}`;

	const hit = aggStore.get(kunci);
	if (hit && Date.now() - hit.at < TTL_AGG_MS) {
		// Salinan array + salinan dangkal tiap baris: pemanggil boleh menandai
		// atau mengurutkan sesukanya tanpa mengotori isi cache.
		return hit.value.map((r) => ({ ...r }));
	}

	// PARALEL, bukan berurutan: `for (const t of rt) await ...` membuat RT 02
	// menunggu RT 01 selesai — dua kali latensi tanpa alasan. Tiap pembacaan
	// berjalan di `als.run` miliknya sendiri, jadi aman bersamaan.
	const perRt = await Promise.all(
		rt.map(async (t) => {
			const rows = await runWithTenant(t, () => baca(tab));
			return rows.map(
				(r): Row => ({ ...r, _id_rt: t.idRt, _nama_rt: t.namaRt }),
			);
		}),
	);
	// Konsisten dengan listKeluarga/listWarga (path non-superadmin): baris
	// soft-deleted (is_aktif=FALSE) tidak boleh muncul di daftar gabungan.
	// Tab tanpa kolom is_aktif lolos apa adanya. Bug produksi 8 Sep: baris
	// KK yang sudah dihapus tetap tampil di mode "Semua RT".
	const hasil = perRt.flat().filter((r) => r.is_aktif !== "FALSE");
	aggStore.set(kunci, { at: Date.now(), value: hasil });
	return hasil.map((r) => ({ ...r }));
}

export type AggregatedTile = {
	totalKk: number;
	totalWarga: number;
	lakiLaki: number;
	perempuan: number;
	usia: { balita: number; anak: number; dewasa: number; lansia: number };
	menungguVerifikasi: number;
	belumDiperbarui: number;
	/** Per-RT breakdown untuk dropdown filter. */
	perRt: Array<{
		id_rt: string;
		nama_rt: string;
		data: Omit<AggregatedTile, "perRt">;
	}>;
};

export async function aggregateRingkasan(
	ringkasanFn: () => Promise<Omit<AggregatedTile, "perRt">>,
): Promise<AggregatedTile> {
	const rt = await listTenants();
	if (rt.length <= 1) {
		// WAJIB runWithTenant: tanpa ini tenant aktif tetap `_all` (spreadsheetId "")
		// dari withSessionTenant, dan getAll() → activeSpreadsheetId() melempar
		// AggregateModeError → 500 body kosong di /dashboard/ringkasan.
		// Sama seperti jalur banyak RT di bawah. Bug produksi 20 Sep.
		const t = rt[0];
		if (!t) {
			const d = await ringkasanFn();
			return { ...d, perRt: [] };
		}
		const d = await runWithTenant(t, ringkasanFn);
		return {
			...d,
			perRt: [{ id_rt: t.idRt, nama_rt: t.namaRt, data: d }],
		};
	}

	const perRt: AggregatedTile["perRt"] = [];
	const total: Omit<AggregatedTile, "perRt"> = {
		totalKk: 0,
		totalWarga: 0,
		lakiLaki: 0,
		perempuan: 0,
		usia: { balita: 0, anak: 0, dewasa: 0, lansia: 0 },
		menungguVerifikasi: 0,
		belumDiperbarui: 0,
	};

	for (const t of rt) {
		const d = await runWithTenant(t, ringkasanFn);
		perRt.push({ id_rt: t.idRt, nama_rt: t.namaRt, data: d });
		total.totalKk += d.totalKk;
		total.totalWarga += d.totalWarga;
		total.lakiLaki += d.lakiLaki;
		total.perempuan += d.perempuan;
		total.usia.balita += d.usia.balita;
		total.usia.anak += d.usia.anak;
		total.usia.dewasa += d.usia.dewasa;
		total.usia.lansia += d.usia.lansia;
		total.menungguVerifikasi += d.menungguVerifikasi;
		total.belumDiperbarui += d.belumDiperbarui;
	}

	return { ...total, perRt };
}
