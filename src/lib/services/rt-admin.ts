import { cached, invalidate } from "@/lib/cache";
import { env } from "@/lib/config";
import { sheetsClient } from "@/lib/sheets/client";
import { append, getAll, updateRows } from "@/lib/sheets/repo";
import {
	invalidateTenants,
	registrySpreadsheetId,
	runWithRegistry,
} from "@/lib/tenant/registry";
import { tambahRtSchemaLike } from "./rt-admin-validation";

/**
 * Manajemen RT untuk superadmin: baca/tulis tab `rt` di registry spreadsheet.
 *
 * Satu-satunya tempat yang boleh menulis registry dari aplikasi. `id_rt` dan
 * `spreadsheet_id` TIDAK pernah diubah lewat sini — keduanya adalah kunci
 * identitas & lokasi data; mengubahnya lewat UI = data RT "hilang" dari
 * pandangan tanpa pindah. Operasi seperti itu tetap manual di spreadsheet.
 *
 * Cache registry (60 s) di-bust setiap tulis supaya perubahan langsung terlihat.
 */

const TAB = "rt";
// Key berbeda dari registry.ts (kini "__registry_tenants"): bentuk data
// berbeda (raw rows snake_case vs Tenant camelCase) tidak boleh berbagi
// slot cache - dulu sama-sama "__registry_rt" dan saling menimpa.
const CACHE_KEY = "__registry_admin_rows";

export type RtAdminRow = {
	id_rt: string;
	nama_rt: string;
	rw: string;
	kelurahan: string;
	spreadsheet_id: string;
	is_aktif: boolean;
};

export class RtDuplicateError extends Error {}
export class RtSheetError extends Error {}

/**
 * Pemetaan satu baris registry ke bentuk UI admin.
 *
 * Dipisah supaya jalur CACHE dan SEGAR memetakan kolom dengan cara yang sama
 * persis — dua salinan mapping gampang jadi tidak sinkron.
 */
function bentuk(row: Record<string, string>): RtAdminRow {
	return {
		id_rt: row.id_rt ?? "",
		nama_rt: row.nama_rt ?? "",
		rw: row.rw ?? "",
		kelurahan: row.kelurahan ?? "",
		spreadsheet_id: row.spreadsheet_id ?? "",
		is_aktif: String(row.is_aktif ?? "").toUpperCase() !== "FALSE",
	};
}

/** Semua baris registry (termasuk nonaktif) — hanya superadmin yang melihat. */
export async function listRtAdmin(): Promise<RtAdminRow[]> {
	const rows = await runWithRegistry(() =>
		cached(CACHE_KEY, () => getAll(TAB)),
	);
	return rows.map(bentuk);
}

/**
 * Daftar registry TANPA cache.
 *
 * Dipakai respons mutasi: `cached()` menyimpan snapshot di variabel module dan
 * tiap instance serverless punya salinannya sendiri, jadi refetch klien sesudah
 * tulis bisa mendarat di instance yang 60 detiknya belum dibuang. Mengirim
 * daftar segar di respons menghapus ketergantungan pada refetch itu.
 */
export async function listRtAdminFresh(): Promise<RtAdminRow[]> {
	const rows = await runWithRegistry(() => getAll(TAB));
	return rows.map(bentuk);
}

/**
 * Spreadsheet tujuan harus kosong (boleh ada header `rt`-nya saja) dan bisa
 * dibuka SA — sama dengan aturan tambah-rt.mjs. Ini mencegah "Make a copy"
 * dari spreadsheet berisi terdaftar sebagai RT baru dan membawa data warga RT
 * lama.
 */
async function pastikanSpreadsheetKosong(
	spreadsheetId: string,
): Promise<Set<string>> {
	let tabs: string[];
	try {
		const meta = await sheetsClient().spreadsheets.get({ spreadsheetId });
		tabs = (meta.data.sheets ?? []).map((s) => s.properties?.title ?? "");
	} catch {
		throw new RtSheetError(
			"Tidak bisa membuka spreadsheet. Pastikan sudah di-share ke service account sebagai Editor.",
		);
	}
	const res = await sheetsClient().spreadsheets.values.batchGet({
		spreadsheetId,
		ranges: tabs.map((t) => `${t}!A1:A3`),
	});
	const berisi = (res.data.valueRanges ?? [])
		.map((vr, i) => ({ tab: tabs[i], baris: (vr.values ?? []).length }))
		.filter((x) => x.baris > 1);
	if (berisi.length > 0) {
		throw new RtSheetError(
			`Spreadsheet sudah berisi data (${berisi.map((b) => b.tab).join(", ")}). Pakai spreadsheet KOSONG — jangan "Make a copy", salinan membawa data RT lama.`,
		);
	}
	return new Set(tabs.filter(Boolean));
}

/**
 * Salin struktur tab (judul + header) dari template ke sheet RT baru.
 *
 * Dua panggilan API untuk berapa pun jumlah tab: satu `batchUpdate` untuk
 * semua `addSheet`, satu `values.batchUpdate` untuk semua header. Loop
 * satu-panggilan-per-tab = 12 request untuk 6 tab, dan kuota tulis Sheets
 * proyek ini 60/menit — satu tambah RT akan memakan seperlimanya.
 *
 * Idempoten terhadap tab yang sudah ada (`tabsAda`): header tidak pernah
 * ditulis ulang, jadi kolom yang sudah punya data tidak bisa bergeser.
 */
async function salinStruktur(
	spreadsheetId: string,
	struktur: { tab: string; header: string[] }[],
	tabsAda: Set<string>,
): Promise<void> {
	const baru = struktur.filter((s) => !tabsAda.has(s.tab));
	if (baru.length === 0) return;
	const sheets = sheetsClient();
	await sheets.spreadsheets.batchUpdate({
		spreadsheetId,
		requestBody: {
			requests: baru.map((s) => ({
				addSheet: { properties: { title: s.tab } },
			})),
		},
	});
	await sheets.spreadsheets.values.batchUpdate({
		spreadsheetId,
		requestBody: {
			valueInputOption: "RAW",
			data: baru.map((s) => ({
				range: `${s.tab}!A1`,
				values: [s.header],
			})),
		},
	});
}

/** Tambah RT baru: baris registry + struktur tab (header saja) di sheet baru. */
export async function tambahRt(input: {
	id_rt: string;
	nama_rt: string;
	rw: string;
	kelurahan: string;
	spreadsheet_id: string;
}): Promise<RtAdminRow> {
	const idRt = input.id_rt.trim().toLowerCase();
	const sheet = input.spreadsheet_id.trim();
	if (!tambahRtSchemaLike(idRt)) {
		throw new RtDuplicateError("ID RT hanya boleh huruf/angka/-/_ (maks 10).");
	}

	const semua = await listRtAdmin();
	if (semua.some((r) => r.id_rt.toLowerCase() === idRt)) {
		throw new RtDuplicateError(`RT "${idRt}" sudah terdaftar.`);
	}
	if (semua.some((r) => r.spreadsheet_id === sheet)) {
		throw new RtDuplicateError("Spreadsheet sudah dipakai RT lain.");
	}
	const tabsAda = await pastikanSpreadsheetKosong(sheet);

	// Struktur tab disalin dari RT pertama yang sudah jalan (header saja).
	const templateId =
		semua.find((r) => r.id_rt !== "" && r.spreadsheet_id)?.spreadsheet_id ??
		env.spreadsheetId();
	const meta = await sheetsClient().spreadsheets.get({
		spreadsheetId: templateId,
	});
	const tabGlobal = new Set(["users", "rt"]);
	const judul = (meta.data.sheets ?? [])
		.map((s) => s.properties?.title ?? "")
		.filter((t) => t && !tabGlobal.has(t));
	const res = await sheetsClient().spreadsheets.values.batchGet({
		spreadsheetId: templateId,
		ranges: judul.map((t) => `${t}!1:1`),
	});
	const struktur = (res.data.valueRanges ?? [])
		.map((vr, i) => ({ tab: judul[i], header: vr.values?.[0] ?? [] }))
		.filter((s) => s.header.length > 0);

	// Sheet baru harus langsung siap pakai: tanpa tab + header, aksi pertama
	// warga gagal `Sheet "keluarga" has no header row`. Dulu blok `struktur`
	// di atas dihitung lalu dibuang — header cuma dibaca dari template RT lain
	// dan tidak pernah ditulis, jadi tiap RT baru harus di-bootstrap manual.
	// `tabsAda` berasal dari cek kosong di atas: tab yang sudah ada dilewati,
	// jadi tidak ada header yang bisa tertimpa.
	await salinStruktur(sheet, struktur, tabsAda);

	await runWithRegistry(() =>
		append(TAB, {
			id_rt: idRt,
			nama_rt: input.nama_rt.trim(),
			rw: input.rw.trim(),
			kelurahan: input.kelurahan.trim(),
			spreadsheet_id: sheet,
			is_aktif: "TRUE",
			dibuat_pada: new Date().toISOString(),
		}),
	);
	runWithRegistry(() => invalidate(CACHE_KEY));
	// Cache daftar tenant key-nya BERBEDA (registry.ts) — tanpa ini RT baru
	// tidak muncul di dropdown sampai TTL habis.
	runWithRegistry(() => invalidateTenants());
	return {
		id_rt: idRt,
		nama_rt: input.nama_rt.trim(),
		rw: input.rw.trim(),
		kelurahan: input.kelurahan.trim(),
		spreadsheet_id: sheet,
		is_aktif: true,
	};
}

/**
 * Edit nama/rw/kelurahan + aktif/nonaktif. `id_rt` & `spreadsheet_id`
 * sengaja tidak menerima patch.
 */
export async function editRt(
	idRt: string,
	patch: {
		nama_rt?: string;
		rw?: string;
		kelurahan?: string;
		is_aktif?: boolean;
	},
): Promise<void> {
	const row: Record<string, string> = {
		diperbarui_pada: new Date().toISOString(),
	};
	if (patch.nama_rt !== undefined) row.nama_rt = patch.nama_rt.trim();
	if (patch.rw !== undefined) row.rw = patch.rw.trim();
	if (patch.kelurahan !== undefined) row.kelurahan = patch.kelurahan.trim();
	if (patch.is_aktif !== undefined)
		row.is_aktif = patch.is_aktif ? "TRUE" : "FALSE";

	await runWithRegistry(() =>
		updateRows(TAB, [{ id: idRt, idCol: "id_rt", patch: row }]),
	);
	runWithRegistry(() => invalidate(CACHE_KEY));
	// Nama/RW baru juga harus tampil di dropdown RT & switcher.
	runWithRegistry(() => invalidateTenants());
}

export { registrySpreadsheetId };
