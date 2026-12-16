/**
 * Operasi baca/tulis dokumen unggahan (PRD-eRTe-Dokumen-Unggahan-Pengurus-v1.0).
 *
 * Metadata di tab `dokumen` (Sheets), biner di penyimpanan objek. Dua sumber ini TIDAK bisa
 * transaksional, jadi urutannya sengaja: **objek dulu, baru Sheets**. Kalau Sheets
 * gagal setelah objek tersimpan, yang tersisa cuma objek yatim (tak terlihat siapa
 * pun) — jauh lebih aman daripada baris metadata yang menunjuk objek tak ada,
 * yang membuat kartu unduhan rusak di halaman warga.
 *
 * ## Tab `dokumen` GLOBAL, bukan per-RT
 *
 * KEPUTUSAN Udi 2026-09-28: "buat di sheet yang general atau management seperti
 * user bro. user juga kalo gak salah ngga disimpen di tiap sheet rt."
 *
 * Dokumen memang milik bersama seluruh pengurus ("itu dokumen shared dokumen.
 * semua pengurus boleh manage... termasuk ketua RW/RT"), jadi tab ini tinggal di
 * spreadsheet REGISTRY/MANAGEMENT — persis seperti `users` — dan diakses lewat
 * `runWithRegistry()`. Kolom `id_rt` TETAP ada, tetapi artinya berubah: dulu ia
 * menentukan spreadsheet MANA yang dibaca (dan karena itu butuh `?rt=`), kini ia
 * hanya jejak audit "diunggah dari RT mana".
 *
 * Kenapa dulu per-RT dan sekarang global: ketua RW tidak punya id_rt, jadi
 * setiap operasi tulis melempar `AggregateModeError` ("Mode Semua RT tidak punya
 * spreadsheet tunggal") dan ia TIDAK BISA mengunggah sama sekali. Satu tab global
 * memutus itu — sama seperti `users`, yang juga global supaya login tidak jadi
 * ayam-dan-telur.
 */

import {
	DOKUMEN_HEADERS,
	type KategoriDokumen,
	TAB_DOKUMEN,
	type TipeDiizinkan,
	type VisibilitasDokumen,
} from "@/lib/schemas/dokumen";
import {
	append,
	getAllOpsional,
	pastikanTab,
	type Row,
	updateBy,
} from "@/lib/sheets/repo";
import type { Tenant } from "@/lib/tenant/context";
import { findTenant, runWithRegistry } from "@/lib/tenant/registry";

export type Dokumen = {
	idDokumen: string;
	judul: string;
	deskripsi: string;
	kategori: KategoriDokumen;
	namaFile: string;
	tipeFile: TipeDiizinkan;
	ukuranBytes: number;
	kunciObjek: string;
	visibilitas: VisibilitasDokumen;
	idRt: string;
	diunggahOleh: string;
	diunggahPada: string;
	jumlahUnduhan: number;
	isAktif: boolean;
};

/**
 * Proyeksi untuk halaman PUBLIK: tanpa `kunciObjek`, tanpa `diunggahOleh`.
 *
 * Halaman /formulir bisa dibuka tanpa akun; path objek dan email pengurus
 * bukan untuk konsumsi publik. Unduhan tetap lewat route ber-guard yang membaca
 * ulang barisnya di server.
 */
export type DokumenPublik = Omit<
	Dokumen,
	"kunciObjek" | "diunggahOleh" | "idRt"
>;

const truthy = (v: string | undefined): boolean =>
	["true", "1", "ya", "yes"].includes((v ?? "").trim().toLowerCase());

function toDokumen(row: Row): Dokumen {
	return {
		idDokumen: row.id_dokumen ?? "",
		judul: row.judul ?? "",
		deskripsi: row.deskripsi ?? "",
		kategori: (row.kategori ?? "lainnya") as KategoriDokumen,
		namaFile: row.nama_file ?? "",
		tipeFile: (row.tipe_file ?? "application/pdf") as TipeDiizinkan,
		ukuranBytes: Number(row.ukuran_bytes ?? 0) || 0,
		kunciObjek: row.kunci_objek ?? "",
		visibilitas: (row.visibilitas ?? "warga") as VisibilitasDokumen,
		idRt: row.id_rt ?? "",
		diunggahOleh: row.diunggah_oleh ?? "",
		diunggahPada: row.diunggah_pada ?? "",
		jumlahUnduhan: Number(row.jumlah_unduhan ?? 0) || 0,
		isAktif: truthy(row.is_aktif),
	};
}

export function kePublik(d: Dokumen): DokumenPublik {
	const { kunciObjek: _k, diunggahOleh: _o, idRt: _r, ...publik } = d;
	return publik;
}

/**
 * Semua dokumen AKTIF — SHARED lintas RT, dari tab GLOBAL.
 *
 * KEPUTUSAN Udi 2026-09-28: dokumen adalah milik bersama seluruh pengurus
 * RW/RT, bukan milik satu RT. "itu dokumen shared dokumen. semua pengurus
 * boleh manage. upload delete edit. termasuk ketua RW/RT. jadi tidak usah
 * ada filter per RT." Karena itu tidak ada lagi penyaringan `idRt` di jalur
 * baca: semua pengurus melihat daftar yang sama.
 *
 * Tab `dokumen` tinggal di spreadsheet REGISTRY/MANAGEMENT (seperti `users`),
 * jadi `runWithRegistry` WAJIB: tanpa itu `getAllOpsional` jatuh ke
 * `activeTenant()` dan membaca spreadsheet RT — yang tidak punya tab ini
 * (atau punya versi basi). `_id_rt` tetap ikut sebagai jejak audit.
 */
export async function listDokumen(_idRt?: string): Promise<Dokumen[]> {
	const rows = await runWithRegistry(() => getAllOpsional(TAB_DOKUMEN));
	return rows.map(toDokumen).filter((d) => d.isAktif);
}

/** Alias historis dari `listDokumen` — dokumen memang shared lintas RT. */
export const listDokumenSemuaRt = listDokumen;

/**
 * Satu dokumen dari tab GLOBAL + tenant pemiliknya.
 *
 * `tenant` masih dikembalikan karena jalur unduh memakainya untuk membuka
 * objek biner — kredensial penyimpanan diambil dalam konteks tenant pemilik
 * unggahan lama. Untuk dokumen baru `id_rt` bisa kosong (unggahan pengurus RW);
 * pemanggil menanganinya dengan konteks registry.
 */
export async function getDokumenSemuaRt(
	idDokumen: string,
): Promise<{ dokumen: Dokumen; tenant: Tenant | null } | null> {
	const rows = await runWithRegistry(() => getAllOpsional(TAB_DOKUMEN));
	// CATATAN: `_id_rt` (dengan garis bawah) DULU diproyeksikan `aggregateFlat`
	// saat membaca per-RT. Di tab global ia tidak ada; yang tersedia hanya
	// kolom `id_rt` biasa lewat `toDokumen`. Memakai `r._id_rt` di sini membuat
	// `idRt` selalu "" dan SETIAP unduhan balas 404.
	const found = rows
		.map((r) => toDokumen(r))
		.find((d) => d.idDokumen === idDokumen && d.isAktif);
	if (!found) return null;

	// `id_rt` kosong = diunggah pengurus RW (mode tanpa RT tunggal). Tenant
	// TIDAK dibutuhkan untuk membaca barisnya (tab-nya global), jadi ini bukan
	// galat — pemanggil memakai konteks registry.
	//
	// PENTING: `id_rt` yang TAK DIKENAL juga tidak boleh menggagalkan bacaan.
	// Tab `dokumen` global, jadi tenant tidak dipakai lagi untuk mengambil
	// barisnya. Dulu baris dengan `id_rt="_rw"` (sentinel cakupan-RW) dijawab
	// 404 di sini — padahal itu justru tanda unggahan pengurus RW yang SAH.
	// Yang tersisa bergantung tenant hanyalah jalur lama `getDokumen` (per-RT).
	if (!found.idRt) return { dokumen: found, tenant: null };
	const tenant = await findTenant(found.idRt);
	return { dokumen: found, tenant: tenant ?? null };
}

/**
 * Nonaktifkan dokumen (soft delete) di tab GLOBAL.
 *
 * Dulu baris dokumen tersebar di spreadsheet masing-masing RT, jadi fungsi ini
 * harus mencari RT pemiliknya lebih dulu. Sejak `dokumen` jadi tab global di
 * sheet REGISTRY/MANAGEMENT (keputusan Udi 2026-09-28), cukup satu tulisan —
 * dan ketua RW tanpa id_rt pun bisa menghapus, yang sebelumnya mustahil.
 *
 * Mengembalikan `true` kalau barisnya ada, `false` kalau tidak — bentuk lama
 * (objek Tenant) sudah tidak bermakna karena tidak ada lagi RT pemilik.
 */
export async function nonaktifkanDokumenSemuaRt(
	idDokumen: string,
): Promise<boolean> {
	const ketemu = await getDokumenSemuaRt(idDokumen);
	if (!ketemu) return false;
	await runWithRegistry(() =>
		updateBy(TAB_DOKUMEN, "id_dokumen", idDokumen, { is_aktif: "FALSE" }),
	);
	return true;
}

/**
 * Satu dokumen dari tab GLOBAL.
 *
 * Dulu fungsi ini anti-IDOR (`idRt` harus sama dengan kolom baris) karena
 * dokumen dianggap milik satu RT. Sejak dokumen jadi SHARED (keputusan Udi
 * 2026-09-28) pemeriksaan itu tidak berlaku lagi: pengurus mana pun boleh
 * mengakses dokumen mana pun. Perlindungan yang tersisa ada di VISIBILITAS
 * (`publik`/`warga`/`pengurus`) yang diperiksa lapisan route.
 *
 * Argumen `_idRt` dipertahankan supaya pemanggil lama tetap kompilasi.
 */
export async function getDokumen(
	_idRt: string,
	idDokumen: string,
): Promise<Dokumen | null> {
	const rows = await runWithRegistry(() => getAllOpsional(TAB_DOKUMEN));
	return (
		rows.map(toDokumen).find((d) => d.idDokumen === idDokumen && d.isAktif) ??
		null
	);
}

export type BuatDokumenInput = {
	/** DIBANGKITKAN PEMANGGIL, bukan di sini — kunci objek harus sama dengan yang
	 *  dipakai saat menulis biner. Lihat catatan di `catatDokumen`. */
	idDokumen: string;
	kunciObjek: string;
	idRt: string;
	judul: string;
	deskripsi: string;
	kategori: KategoriDokumen;
	visibilitas: VisibilitasDokumen;
	namaFile: string;
	tipeFile: TipeDiizinkan;
	ukuranBytes: number;
	diunggahOleh: string;
};

/**
 * Siapkan tab + header di spreadsheet REGISTRY (`users` ada di sana juga).
 *
 * `runWithRegistry` WAJIB: tanpa itu `pasikanTab` menulis ke spreadsheet RT
 * aktif — membuat tab kosong di setiap RT, sementara pembacaan global tetap
 * tidak menemukan dokumennya.
 */
export async function pastikanTabDokumen(): Promise<void> {
	await runWithRegistry(() => pastikanTab(TAB_DOKUMEN, [...DOKUMEN_HEADERS]));
}

/**
 * Catat metadata SETELAH biner tersimpan di penyimpanan objek.
 *
 * `idDokumen` + `kunciObjek` diterima dari PEMANGGIL, tidak dibangkitkan di
 * sini. Alasannya bug yang sudah pernah terjadi: kalau ULID dibangkitkan dua
 * kali (sekali untuk menulis objek, sekali di sini), objek tersimpan di kunci
 * pertama sementara baris Sheets menunjuk kunci kedua. Unggahan "berhasil"
 * tanpa error, tapi setiap unduhan balas 410. Satu sumber kebenaran: pemanggil.
 *
 * `id_dokumen` = ULID (acak, bukan berurutan) supaya tak bisa ditebak (§4).
 */
export async function catatDokumen(input: BuatDokumenInput): Promise<void> {
	// Tab mungkin belum ada (sheet baru). `append` melempar kalau baris header
	// tak ada, dan itu akan menggagalkan unggahan yang binernya SUDAH tersimpan —
	// jadi tab dipastikan lebih dulu. Idempoten + memo per-instance.
	await pastikanTabDokumen();
	// `runWithRegistry` WAJIB: tab `dokumen` global. Tanpa ini `append` jatuh ke
	// `activeSpreadsheetId()` dan melempar AggregateModeError untuk ketua RW
	// (mode "Semua RT" tidak punya spreadsheet tunggal) — dulu inilah yang
	// membuat pengurus RW sama sekali tidak bisa mengunggah.
	//
	// `id_rt` tetap ditulis walau kosong: ia KOLOM jejak audit, bukan lagi
	// penentu spreadsheet mana yang dibaca.
	await runWithRegistry(() =>
		append(TAB_DOKUMEN, {
			id_dokumen: input.idDokumen,
			judul: input.judul,
			deskripsi: input.deskripsi,
			kategori: input.kategori,
			nama_file: input.namaFile,
			tipe_file: input.tipeFile,
			ukuran_bytes: String(input.ukuranBytes),
			kunci_objek: input.kunciObjek,
			visibilitas: input.visibilitas,
			id_rt: input.idRt,
			diunggah_oleh: input.diunggahOleh,
			diunggah_pada: new Date().toISOString(),
			jumlah_unduhan: "0",
			is_aktif: "TRUE",
		}),
	);
}

/**
 * Nonaktifkan (soft delete) — §9 keputusan 5: jejak audit tetap, blob disimpan
 * supaya salah hapus masih bisa dipulihkan.
 */
export async function nonaktifkanDokumen(idDokumen: string): Promise<boolean> {
	try {
		await runWithRegistry(() =>
			updateBy(TAB_DOKUMEN, "id_dokumen", idDokumen, { is_aktif: "FALSE" }),
		);
		return true;
	} catch {
		return false;
	}
}

/** Tambah penghitung unduhan. Best-effort: gagal hitung bukan alasan gagal unduh. */
export async function tambahUnduhan(d: Dokumen): Promise<void> {
	try {
		// Konteks registry: tab `dokumen` global, jadi mode "Semua RT" pun bisa
		// menulis. Best-effort — kalau gagal, unduhan warga tetap jalan.
		await runWithRegistry(() =>
			updateBy(TAB_DOKUMEN, "id_dokumen", d.idDokumen, {
				jumlah_unduhan: String(d.jumlahUnduhan + 1),
			}),
		);
	} catch {
		// sengaja diabaikan — angka statistik tidak boleh memblokir unduhan warga
	}
}

/** Total byte terpakai satu RT, untuk tampilan kuota di halaman kelola (§7 aturan 10). */
export async function totalUkuran(
	idRt: string,
): Promise<{ jumlah: number; bytes: number }> {
	return totalUkuranDari(await listDokumen(idRt));
}

/**
 * Total byte terpakai atas SELURUH kumpulan dokumen shared.
 *
 * Sejak filter per RT dibuang (keputusan Udi 2026-09-28) kuota tidak lagi
 * dihitung per RT: yang dilihat & dikelola semua pengurus adalah satu kumpulan
 * yang sama, jadi angka kuota pun harus mencerminkan kumpulan itu. `listDokumen`
 * sudah membaca seluruh tab, jadi tinggal dijumlahkan lewat `totalUkuranDari`.
 */
export async function totalUkuranSemuaRt(): Promise<{
	jumlah: number;
	bytes: number;
}> {
	return totalUkuranDari(await listDokumen());
}

/**
 * Total dari daftar yang SUDAH dibaca. Dipakai mode "Semua RT" supaya tab tidak
 * dibaca dua kali (list + hitung) hanya untuk angka kuota.
 */
export function totalUkuranDari(daftar: Dokumen[]): {
	jumlah: number;
	bytes: number;
} {
	return {
		jumlah: daftar.length,
		bytes: daftar.reduce((a, d) => a + d.ukuranBytes, 0),
	};
}
