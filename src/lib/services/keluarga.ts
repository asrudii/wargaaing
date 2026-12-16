import { ulid } from "ulid";
import { cached, invalidate } from "@/lib/cache";
import { rtConfig } from "@/lib/config";
import type {
	KeluargaCreateInput,
	KeluargaUpdateInput,
	WargaUpdateInput,
} from "@/lib/schemas/keluarga";
import { STATUS } from "@/lib/services/status";
import {
	appendRows,
	findBy,
	getAll,
	pastikanTab,
	type Row,
	updateBy,
	updateRows,
} from "@/lib/sheets/repo";
import { currentTenantOrNull } from "@/lib/tenant/context";
import { wilayahUntuk } from "@/lib/tenant/wilayah";

/**
 * Header tab `keluarga`/`warga`, cermin dari `scripts/init-sheet.ts`.
 *
 * Dulu kedua tab ini hanya lahir dari skrip bootstrap manual. RT yang baru
 * ditambah lewat UI tidak melewatinya, jadi warga pertama di RT itu gagal
 * `Sheet "keluarga" has no header row`. Sejak itu `tambahRt()` menyalin
 * struktur, tapi RT yang dibuat SEBELUM perbaikan tetap kosong — karena itu
 * pastikanTab() dipanggil juga di sini (idempoten, header tidak pernah
 * ditimpa).
 */
const KELUARGA_HEADERS = [
	"id_keluarga",
	"no_kk",
	"nama_kepala_keluarga",
	"nik_kepala_keluarga",
	"alamat",
	"blok_gang",
	"rt",
	"rw",
	"kelurahan_desa",
	"kecamatan",
	"kabupaten_kota",
	"provinsi",
	"status_kepemilikan_rumah",
	"no_telepon_kk",
	"email_kk",
	"jumlah_anggota",
	"status_verifikasi",
	"dibuat_oleh",
	"dibuat_pada",
	"diperbarui_oleh",
	"diperbarui_pada",
	"diverifikasi_oleh",
	"diverifikasi_pada",
	"consent_pdp",
	"consent_pada",
	"is_aktif",
];

const WARGA_HEADERS = [
	"id_warga",
	"id_keluarga",
	"no_kk",
	"nik",
	"nama_lengkap",
	"jenis_kelamin",
	"tempat_lahir",
	"tanggal_lahir",
	"agama",
	"pendidikan_terakhir",
	"jenis_pekerjaan",
	"golongan_darah",
	"status_perkawinan",
	"status_hubungan_dalam_keluarga",
	"kewarganegaraan",
	"no_paspor",
	"no_kitas_kitap",
	"nama_ayah",
	"nama_ibu",
	"no_telepon",
	"status_tinggal",
	"tanggal_status_tinggal",
	"keterangan_status",
	"status_verifikasi",
	"dibuat_oleh",
	"dibuat_pada",
	"diperbarui_oleh",
	"diperbarui_pada",
	"is_aktif",
];

/**
 * Create a KK + its members. §6.1/§6.2 + §8 (no transactions → batch write).
 * Uniqueness checked against a fresh read right before write; the nightly
 * integrity job (§8) is the backstop for any residual race.
 *
 * `pengurus` entry is self-verifying → TERVERIFIKASI immediately (§7.2 step 6);
 * warga self-service starts at MENUNGGU VERIFIKASI (§7.3).
 *
 * ponytail: warga rows appended per-member loop-free but in a second call —
 * a partial keluarga-without-warga is possible if the process dies between.
 * add when: true cross-tab atomicity needed (batchUpdateByDataFilter, M2).
 */
export async function createKeluarga(
	input: KeluargaCreateInput,
	actorEmail: string,
	byPengurus: boolean,
): Promise<{ id_keluarga: string; status_verifikasi: string }> {
	// Keduanya di muka, SEBELUM tulis apa pun: kalau `warga` dibuat menyusul
	// sesudah baris keluarga masuk, kegagalan di tengah meninggalkan KK tanpa
	// anggota — dan panggilan berikutnya ditolak sebagai duplikat no_kk.
	await pastikanTab("keluarga", KELUARGA_HEADERS);
	await pastikanTab("warga", WARGA_HEADERS);

	// Dedupe: no_kk unique among active rows (§8).
	const dup = await findBy("keluarga", "no_kk", input.no_kk);
	if (dup && dup.is_aktif !== "FALSE") {
		throw new DuplicateError(`No. KK ${input.no_kk} sudah terdaftar`);
	}

	const status = byPengurus ? STATUS.TERVERIFIKASI : STATUS.MENUNGGU;
	const now = new Date().toISOString();
	const idKeluarga = ulid();
	// Wilayah dari RT yang sedang dilayani, bukan dari env build-time: KK milik
	// warga RT 01 tidak boleh tercatat sebagai RT 02 hanya karena env produksi
	// masih menyebut 02 (dan kolom ini ikut tercetak di surat).
	const wilayah = wilayahUntuk(
		currentTenantOrNull()?.idRt,
		currentTenantOrNull(),
		rtConfig,
	);
	const kepala = input.anggota.find(
		(a) => a.status_hubungan_dalam_keluarga === "Kepala Keluarga",
	);
	if (!kepala) throw new Error("Kepala Keluarga tidak ditemukan");

	await appendRows("keluarga", [
		{
			id_keluarga: idKeluarga,
			no_kk: input.no_kk,
			nama_kepala_keluarga: kepala.nama_lengkap,
			nik_kepala_keluarga: kepala.nik,
			alamat: input.alamat,
			blok_gang: input.blok_gang,
			rt: wilayah.rt,
			rw: wilayah.rw,
			kelurahan_desa: wilayah.kelurahan,
			kecamatan: wilayah.kecamatan,
			kabupaten_kota: wilayah.kota,
			provinsi: wilayah.provinsi,
			status_kepemilikan_rumah: input.status_kepemilikan_rumah,
			no_telepon_kk: input.no_telepon_kk,
			email_kk: input.email_kk,
			jumlah_anggota: String(input.anggota.length),
			status_verifikasi: status,
			dibuat_oleh: actorEmail,
			dibuat_pada: now,
			diperbarui_oleh: actorEmail,
			diperbarui_pada: now,
			diverifikasi_oleh: byPengurus ? actorEmail : "",
			diverifikasi_pada: byPengurus ? now : "",
			consent_pdp: "TRUE",
			consent_pada: now,
			is_aktif: "TRUE",
		},
	]);

	await appendRows(
		"warga",
		input.anggota.map((a) => ({
			id_warga: ulid(),
			id_keluarga: idKeluarga,
			no_kk: input.no_kk,
			nik: a.nik,
			nama_lengkap: a.nama_lengkap.toUpperCase(),
			jenis_kelamin: a.jenis_kelamin,
			tempat_lahir: a.tempat_lahir,
			tanggal_lahir: a.tanggal_lahir,
			agama: a.agama,
			pendidikan_terakhir: a.pendidikan_terakhir,
			jenis_pekerjaan: a.jenis_pekerjaan,
			golongan_darah: a.golongan_darah,
			status_perkawinan: a.status_perkawinan,
			status_hubungan_dalam_keluarga: a.status_hubungan_dalam_keluarga,
			kewarganegaraan: a.kewarganegaraan,
			no_paspor: a.kewarganegaraan === "WNA" ? a.no_paspor : "",
			no_kitas_kitap: a.kewarganegaraan === "WNA" ? a.no_kitas_kitap : "",
			nama_ayah: a.nama_ayah,
			nama_ibu: a.nama_ibu,
			no_telepon: a.no_telepon,
			status_tinggal: "Tinggal di RT",
			status_verifikasi: status,
			dibuat_oleh: actorEmail,
			dibuat_pada: now,
			diperbarui_oleh: actorEmail,
			diperbarui_pada: now,
			is_aktif: "TRUE",
		})),
	);

	// New rows written — drop snapshots so the next read is fresh (§8).
	invalidate("keluarga");
	invalidate("warga");

	return { id_keluarga: idKeluarga, status_verifikasi: status };
}

/**
 * Soft-delete a KK and all its members (§8: register stays true, nothing is
 * physically removed). Sets is_aktif = FALSE on the keluarga row and every
 * warga row sharing its id_keluarga. Optimistic-locked on the KK's
 * `diperbarui_pada`. Pengurus-only (enforced at the route).
 */
export async function deleteKeluarga(
	id: string,
	actorEmail: string,
	expectVersion?: string,
): Promise<void> {
	const now = new Date().toISOString();
	// KK first (also enforces the optimistic lock + existence).
	await updateBy(
		"keluarga",
		"id_keluarga",
		id,
		{ is_aktif: "FALSE", diperbarui_oleh: actorEmail, diperbarui_pada: now },
		expectVersion,
	);
	// Archive every member of this KK — ONE batch write, not per-row.
	// Per-row updateBy re-reads the full grid each time; a 5-member KK was
	// 12 sequential Sheets calls → Vercel timeout mid-run → client sees an
	// error while the KK row is already archived ("error but data deleted").
	const wargaRows = await getAll("warga");
	const members = wargaRows.filter(
		(w) => w.id_keluarga === id && w.is_aktif !== "FALSE",
	);
	if (members.length > 0) {
		await updateRows(
			"warga",
			members.map((w) => ({
				id: w.id_warga,
				patch: {
					is_aktif: "FALSE",
					diperbarui_oleh: actorEmail,
					diperbarui_pada: now,
				},
			})),
		);
	}
	invalidate("keluarga");
	invalidate("warga");
}

/** All active members of a KK, ordered Kepala Keluarga first. */
export async function listAnggota(idKeluarga: string): Promise<Row[]> {
	const rows = await listWarga();
	return rows
		.filter((r) => r.id_keluarga === idKeluarga)
		.sort((a, b) =>
			a.status_hubungan_dalam_keluarga === "Kepala Keluarga"
				? -1
				: b.status_hubungan_dalam_keluarga === "Kepala Keluarga"
					? 1
					: 0,
		);
}

export class DuplicateError extends Error {}

/** All active KK, cache-served (§8). */
export async function listKeluarga(): Promise<Row[]> {
	const rows = await cached("keluarga", () => getAll("keluarga"));
	return rows.filter((r) => r.is_aktif !== "FALSE");
}

/** All active warga, cache-served (§8). Serves directory + search. */
export async function listWarga(): Promise<Row[]> {
	const rows = await cached("warga", () => getAll("warga"));
	return rows.filter((r) => r.is_aktif !== "FALSE");
}

/**
 * Daftar KK AKTIF tanpa cache — dipakai respons tulis supaya klien tidak
 * menyajikan snapshot basi milik instance serverless lain (laporan 12 Sep).
 */
export async function listKeluargaFresh(): Promise<Row[]> {
	const rows = await getAll("keluarga");
	return rows.filter((r) => r.is_aktif !== "FALSE");
}

/** Daftar warga AKTIF tanpa cache — kontrak sama dengan listKeluargaFresh. */
export async function listWargaFresh(): Promise<Row[]> {
	const rows = await getAll("warga");
	return rows.filter((r) => r.is_aktif !== "FALSE");
}

/** One KK by id, or null. */
export async function getKeluarga(id: string): Promise<Row | null> {
	const rows = await listKeluarga();
	return rows.find((r) => r.id_keluarga === id) ?? null;
}

/**
 * Fresh read untuk form edit — TIDAK lewat cache (§8). GET detail edit yang
 * menyuplai token If-Match harus melihat diperbarui_pada terbaru; kalau dari
 * cache 60 s, instance serverless lain bisa sudah menulis versi lebih baru
 * dan PATCH-nya gagal 409 tanpa ada yang mengubah data.
 */
export async function getKeluargaByIdFresh(id: string): Promise<Row | null> {
	const rows = await getAll("keluarga");
	return (
		rows.find((r) => r.id_keluarga === id && r.is_aktif !== "FALSE") ?? null
	);
}

/** Fresh read warga — kontrak sama dengan getKeluargaByIdFresh (§8). */
export async function getWargaFresh(id: string): Promise<Row | null> {
	const rows = await getAll("warga");
	return rows.find((r) => r.id_warga === id && r.is_aktif !== "FALSE") ?? null;
}

/** One warga by id, or null (active + inactive; caller decides). */
export async function getWarga(id: string): Promise<Row | null> {
	const rows = await cached("warga", () => getAll("warga"));
	return rows.find((r) => r.id_warga === id) ?? null;
}

/**
 * Patch editable KK fields (§6.1). Optimistic lock on `diperbarui_pada`
 * (§8): the caller passes the token it read; a mismatch → ConflictError.
 * Only whitelisted fields are written — identity columns never move here.
 */
export async function updateKeluarga(
	id: string,
	patch: KeluargaUpdateInput,
	actorEmail: string,
	expectVersion: string,
): Promise<Row> {
	const now = new Date().toISOString();
	const merged = await updateBy(
		"keluarga",
		"id_keluarga",
		id,
		{ ...patch, diperbarui_oleh: actorEmail, diperbarui_pada: now },
		expectVersion,
	);
	invalidate("keluarga");
	return merged;
}

/**
 * Patch editable warga fields (§6.2). Optimistic lock on `diperbarui_pada`
 * (§8). Only whitelisted fields written — nik/id_keluarga never move here.
 */
export async function updateWarga(
	id: string,
	patch: WargaUpdateInput,
	actorEmail: string,
	expectVersion: string,
): Promise<Row> {
	const now = new Date().toISOString();
	// nama_lengkap kept uppercase for consistent search/sort (matches create).
	const norm = patch.nama_lengkap
		? { ...patch, nama_lengkap: patch.nama_lengkap.toUpperCase() }
		: patch;
	const merged = await updateBy(
		"warga",
		"id_warga",
		id,
		{ ...norm, diperbarui_oleh: actorEmail, diperbarui_pada: now },
		expectVersion,
	);
	invalidate("warga");
	return merged;
}

/**
 * Flow D lifecycle (§7.5): mark a warga Pindah/Meninggal. Sets status_tinggal
 * + date (+ optional keterangan) and soft-deletes the row (is_aktif = FALSE) —
 * the register stays true. Optimistic-locked on `diperbarui_pada` (§8).
 */
export async function setStatusTinggal(
	id: string,
	input: {
		status_tinggal: "Pindah" | "Meninggal";
		tanggal_status_tinggal: string;
		keterangan_status?: string;
	},
	actorEmail: string,
	expectVersion: string,
): Promise<Row> {
	const now = new Date().toISOString();
	const merged = await updateBy(
		"warga",
		"id_warga",
		id,
		{
			status_tinggal: input.status_tinggal,
			tanggal_status_tinggal: input.tanggal_status_tinggal,
			keterangan_status: input.keterangan_status ?? "",
			is_aktif: "FALSE",
			diperbarui_oleh: actorEmail,
			diperbarui_pada: now,
		},
		expectVersion,
	);
	invalidate("warga");
	return merged;
}
