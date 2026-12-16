import { sheetsClient } from "@/lib/sheets/client";
import { denganRetryKuota, kuotaHabis } from "@/lib/sheets/retry-sheets";
import { activeSpreadsheetId } from "@/lib/tenant/active";

/**
 * Generic sheet access. Resolves columns by header name (row 1), never by
 * index — sorting or inserting columns in the Sheets UI stays harmless (§8).
 * All writes RAW so leading zeros in NIK/KK/phone survive (§8).
 *
 * Server-side only. Rows are addressed by their `id_*` ULID, never row number.
 */

/** A row as a header->value record. */
export type Row = Record<string, string>;

async function readGrid(tab: string): Promise<string[][]> {
	// Kuota Sheets (60 read/menit) membalas 429 dan pulih dalam hitungan detik.
	// Tanpa retry, satu semburan request membuat warga melihat daftar KOSONG
	// tanpa pesan apa pun (temuan E2E 12 Sep). Baca boleh diulang, tulis tidak.
	const res = await denganRetryKuota(async () =>
		sheetsClient().spreadsheets.values.get({
			spreadsheetId: await activeSpreadsheetId(),
			range: tab,
			valueRenderOption: "UNFORMATTED_VALUE",
			// Force text so 0171... never comes back as a number.
			dateTimeRenderOption: "FORMATTED_STRING",
		}),
	);
	return (res.data.values as string[][]) ?? [];
}

function toRows(grid: string[][]): { headers: string[]; rows: Row[] } {
	const [headers = [], ...body] = grid;
	const rows = body.map((cells) => {
		const r: Row = {};
		headers.forEach((h, i) => {
			r[h] = cells[i] != null ? String(cells[i]) : "";
		});
		return r;
	});
	return { headers, rows };
}

/** Read all rows of a tab as header-keyed records. */
export async function getAll(tab: string): Promise<Row[]> {
	try {
		return toRows(await readGrid(tab)).rows;
	} catch (e) {
		throw bersihkanGalatSheets(e, tab);
	}
}

/**
 * Buang galat Google dari batas RSC.
 *
 * KENAPA (Udi 2026-09-28 — "suka tiba-tiba 'This page couldn't load'"):
 *
 * Saat kuota baca Sheets habis, `googleapis` melempar `GaxiosError` — objek
 * yang membawa FUNGSI hidup di dalamnya (`paramsSerializer`, `validateStatus`,
 * `errorRedactor`) plus objek `Response` berisi stream. Kalau galat ini dibiarkan
 * naik sampai melewati batas server→client, Next gagal menyerialkannya dan
 * browser menampilkan React #441 ("Functions cannot be passed directly to
 * Client Components") — pesan yang menyesatkan: akarnya kuota, bukan prop.
 *
 * Galat yang kita lempar ulang hanya teks + penanda kuota, sehingga aman
 * diserialkan dan bisa ditangani `error.tsx` dengan pesan yang benar.
 */
function bersihkanGalatSheets(e: unknown, tab: string): Error {
	if (!kuotaHabis(e)) return e instanceof Error ? e : new Error(String(e));
	const galat = new Error(
		`Kuota baca Google Sheets habis saat membaca "${tab}". Tunggu ±1 menit lalu coba lagi.`,
	);
	galat.name = "KuotaSheetsHabis";
	(galat as Error & { kuota?: boolean }).kuota = true;
	return galat;
}

/**
 * Sheets membalas 400 "Unable to parse range: <tab>" untuk tab yang belum ada.
 * Hanya bentuk itu yang berarti "kosong"; kegagalan lain (kuota, izin) bukan.
 * Pelajaran 12 Sep: `catch` menyeluruh membuat kegagalan menyamar jadi
 * "tidak ada data" — persis yang tidak boleh diulang di sini.
 */
function tabBelumAda(err: unknown): boolean {
	const e = err as { code?: number | string; message?: string } | null;
	if (!e || Number(e.code) !== 400) return false;
	return /unable to parse range/i.test(String(e.message ?? ""));
}

/**
 * Baca tab yang boleh BELUM ADA (kas/iuran dibuat oleh aplikasi, bukan manual).
 * Tab kosong → []; gagal baca sungguhan → tetap dilempar.
 */
export async function getAllOpsional(tab: string): Promise<Row[]> {
	try {
		return await getAll(tab);
	} catch (e) {
		if (tabBelumAda(e)) return [];
		throw e;
	}
}

/**
 * Pastikan tab + baris header ada; buat kalau belum (idempotent).
 *
 * Tab eRTe dibuat manual lewat UI Sheets sampai sekarang — kas & iuran adalah
 * tab pertama yang lahir dari aplikasi, dan fitur tak boleh mati hanya karena
 * pengurus lupa bikin tabnya. Header ditulis SEKALI, tidak pernah ditimpa,
 * supaya kolom yang sudah ada tidak bergeser.
 *
 * ponytail: hanya menangani tab yang BELUM ada sama sekali. add when: kolom
 * baru perlu ditambahkan ke tab yang sudah punya data (butuh migrasi).
 */
export async function pastikanTab(
	tab: string,
	headers: string[],
): Promise<void> {
	// Memo per-instance: tanpa ini tiap penulisan menambah satu read, padahal
	// kuota Sheets proyek ini 60 read/menit (kelas bug yang sudah pernah bikin
	// daftar tampil kosong). Per-instance cukup — kalau instance lain belum
	// pernah memastikan, ia memastikan sendiri.
	//
	// Kunci memo memuat SPREADSHEET, bukan hanya nama tab: tab `donasi_kontribusi`
	// dan `kas` hidup satu salinan PER RT, dan memo bertab-saja membuat RT kedua
	// dilewati — tabnya tak pernah dibuat di sana, lalu `append` gagal
	// "has no header row" hanya untuk RT itu.
	const key = `${await activeSpreadsheetId()}:${tab}`;
	if (tabDipastikan.has(key)) return;
	await pastikanTabSekali(tab, headers);
	tabDipastikan.add(key);
}

const tabDipastikan = new Set<string>();

/**
 * Tambahkan header yang BELUM ada ke tab yang sudah punya header, di KANAN.
 *
 * `pastikanTab` hanya menangani tab yang belum ada sama sekali; menambah kolom
 * ke tab berisi data dulu berarti edit manual di Sheets UI. Kolom yang lupa
 * ditambahkan membuat `append()` MEMBUANG nilainya TANPA error
 * (`headers.map(h => record[h] ?? "")`) — kelas bug yang sudah pernah terjadi:
 * `email_pemohon` hilang dari tab `surat`, dan registry staging tertinggal 5
 * kolom `users` sehingga pendaftar kehilangan RT + klaim identitasnya senyap.
 *
 * Menempel di kanan, tidak menyisipkan: kolom yang sudah ada tak bergeser, dan
 * `toRows` memetakan lewat NAMA header jadi urutan tidak penting.
 */
export async function pastikanKolom(
	tab: string,
	headers: string[],
): Promise<void> {
	// Kunci memo per-SPREADSHEET, alasannya sama dengan `pastikanTab`: tab per-RT
	// bisa punya kolom yang berbeda, dan memo bertab-saja melewati RT berikutnya.
	const key = `${await activeSpreadsheetId()}:${tab}`;
	if (kolomDipastikan.has(key)) return;
	const { headers: ada } = toRows(await readGrid(tab));
	if (ada.length === 0) throw new Error(`Sheet "${tab}" has no header row`);
	const kurang = headers.filter((h) => !ada.includes(h));
	if (kurang.length > 0) {
		await sheetsClient().spreadsheets.values.update({
			spreadsheetId: await activeSpreadsheetId(),
			range: `${tab}!A1`,
			valueInputOption: "RAW",
			requestBody: { values: [[...ada, ...kurang]] },
		});
	}
	kolomDipastikan.add(key);
}

const kolomDipastikan = new Set<string>();

async function pastikanTabSekali(
	tab: string,
	headers: string[],
): Promise<void> {
	const sheets = sheetsClient();
	const ssId = await activeSpreadsheetId();
	// Hanya "Unable to parse range" (= tab belum ada) yang boleh jadi null.
	// Kegagalan lain (kuota, izin) dilempar — kalau ditelan, kegagalan baca
	// menyamar jadi "tab belum ada" lalu addSheet gagal dengan pesan menyesatkan.
	let grid: unknown[][] | undefined;
	try {
		grid = (
			await sheets.spreadsheets.values.get({ spreadsheetId: ssId, range: tab })
		).data.values as unknown[][] | undefined;
	} catch (e) {
		if (!tabBelumAda(e)) throw e;
	}
	if (grid && grid.length > 0) return;

	if (!grid) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: ssId,
			requestBody: {
				requests: [{ addSheet: { properties: { title: tab } } }],
			},
		});
	}
	await sheets.spreadsheets.values.update({
		spreadsheetId: ssId,
		range: `${tab}!A1`,
		valueInputOption: "RAW",
		requestBody: { values: [headers] },
	});
}

/** First row where `col` === `value`, or null. */
export async function findBy(
	tab: string,
	col: string,
	value: string,
): Promise<Row | null> {
	const rows = await getAll(tab);
	return rows.find((r) => r[col] === value) ?? null;
}

/** Append one record; missing headers become empty cells. RAW write. */
export async function append(tab: string, record: Row): Promise<void> {
	const { headers } = toRows(await readGrid(tab));
	if (headers.length === 0) {
		throw new Error(`Sheet "${tab}" has no header row`);
	}
	const line = headers.map((h) => record[h] ?? "");
	await sheetsClient().spreadsheets.values.append({
		spreadsheetId: await activeSpreadsheetId(),
		range: tab,
		valueInputOption: "RAW",
		insertDataOption: "INSERT_ROWS",
		requestBody: { values: [line] },
	});
}

/** Append many records to one tab in a single RAW write (batch-atomic). */
export async function appendRows(tab: string, records: Row[]): Promise<void> {
	if (records.length === 0) return;
	const { headers } = toRows(await readGrid(tab));
	if (headers.length === 0) {
		throw new Error(`Sheet "${tab}" has no header row`);
	}
	const values = records.map((r) => headers.map((h) => r[h] ?? ""));
	await sheetsClient().spreadsheets.values.append({
		spreadsheetId: await activeSpreadsheetId(),
		range: tab,
		valueInputOption: "RAW",
		insertDataOption: "INSERT_ROWS",
		requestBody: { values },
	});
}

/**
 * Append one record and return the 1-based sheet row the SERVER assigned it.
 *
 * Sheets has no transactions, so a client-side "read max, add one" counter can
 * hand the same number to two concurrent writers. `values.append` answers with
 * `updatedRange` (e.g. `surat!A7:N7`) — the row is decided server-side, so two
 * simultaneous appends always land on different rows. Used to allocate surat
 * numbers without a lock (PRD §4.4).
 */
export async function appendReturningRow(
	tab: string,
	record: Row,
): Promise<number> {
	const { headers } = toRows(await readGrid(tab));
	if (headers.length === 0) {
		throw new Error(`Sheet "${tab}" has no header row`);
	}
	const line = headers.map((h) => record[h] ?? "");
	const res = await sheetsClient().spreadsheets.values.append({
		spreadsheetId: await activeSpreadsheetId(),
		range: tab,
		valueInputOption: "RAW",
		insertDataOption: "INSERT_ROWS",
		requestBody: { values: [line] },
	});
	const range = res.data.updates?.updatedRange ?? "";
	const row = Number(/!\D+(\d+)/.exec(range)?.[1]);
	if (!Number.isFinite(row)) {
		throw new Error(`Cannot parse updatedRange from append: "${range}"`);
	}
	return row;
}

/** Thrown when the optimistic-lock token doesn't match (§8). */
/**
 * Batch-update multiple rows in one tab via a single values.batchUpdate.
 * Each entry maps to one full row rewrite (same semantics as updateBy,
 * but N rows in ONE Sheets API call — no per-row grid re-read).
 */
export async function updateRows(
	tab: string,
	updates: { id: string; idCol?: string; patch: Row }[],
): Promise<void> {
	if (updates.length === 0) return;
	const idCol = updates[0]?.idCol ?? "id_warga";
	const grid = await readGrid(tab);
	const { headers, rows } = toRows(grid);
	const data = [];
	for (const u of updates) {
		const idx = rows.findIndex((r) => r[idCol] === u.id);
		if (idx === -1) continue;
		const merged = { ...rows[idx], ...u.patch };
		const line = headers.map((h) => merged[h] ?? "");
		data.push({
			range: `${tab}!A${idx + 2}`,
			values: [line],
		});
	}
	if (data.length === 0) return;
	await sheetsClient().spreadsheets.values.batchUpdate({
		spreadsheetId: await activeSpreadsheetId(),
		requestBody: { valueInputOption: "RAW", data },
	});
}

export class ConflictError extends Error {}

/** Thrown when no row matches the id. */
export class NotFoundError extends Error {}

/**
 * Patch a row addressed by `idCol` === `id`, merging `patch` over current
 * values and writing the whole row back (RAW). Rows resolved by id, never
 * by a stored index (§8).
 *
 * Optimistic lock: if `expectVersion` is given, the row's `diperbarui_pada`
 * must still equal it or the write is rejected with ConflictError (§8).
 */
export async function updateBy(
	tab: string,
	idCol: string,
	id: string,
	patch: Row,
	expectVersion?: string,
): Promise<Row> {
	const grid = await readGrid(tab);
	const { headers, rows } = toRows(grid);
	const idx = rows.findIndex((r) => r[idCol] === id);
	if (idx === -1) throw new NotFoundError(`${tab}.${idCol} = ${id} not found`);

	const current = rows[idx];
	if (
		expectVersion !== undefined &&
		current.diperbarui_pada !== expectVersion
	) {
		throw new ConflictError(
			`Data diubah oleh ${current.diperbarui_oleh || "orang lain"}. Muat ulang.`,
		);
	}

	const merged = { ...current, ...patch };
	const line = headers.map((h) => merged[h] ?? "");
	// Row 1 = header; data row `idx` sits at spreadsheet row idx + 2.
	const rowNum = idx + 2;
	await sheetsClient().spreadsheets.values.update({
		spreadsheetId: await activeSpreadsheetId(),
		range: `${tab}!A${rowNum}`,
		valueInputOption: "RAW",
		requestBody: { values: [line] },
	});
	return merged;
}

/**
 * Delete rows addressed by `idCol` === any id in `ids`, in ONE round trip.
 *
 * Uses the Sheets API `deleteDimension` request to remove the entire row
 * (shifting subsequent rows up), NOT a blank-out (which leaves empty rows
 * that break `getAll` and `findBy`).
 *
 * Reads the grid and the spreadsheet metadata ONCE and ships every
 * deleteDimension in a single batchUpdate. A loop of one call per row is 3
 * Sheets calls per row, and Vercel Hobby (10 s) kills the request mid-loop,
 * leaving a partial delete ("error shown, but rows were gone after refresh").
 *
 * EVERY row matching an id is deleted, not just the first. `users.email` is a
 * logical PK with no unique constraint behind it, so concurrent logins
 * (createPendingUser) can leave several rows for one email; deleting only the
 * first one makes the account reappear after refetch. Accepts a single id so
 * callers never need a separate single-row delete.
 *
 * Indices inside one batchUpdate all address the ORIGINAL grid, so they are
 * processed descending: deleting a lower row first would shift everything
 * above it and make the remaining indices point at the wrong rows.
 *
 * ponytail: omits `includeGridData`; the metadata call only needs sheetId.
 */
export async function deleteRows(
	tab: string,
	idCol: string,
	ids: string | string[],
): Promise<number> {
	const want = new Set(Array.isArray(ids) ? ids : [ids]);
	if (want.size === 0) return 0;
	const grid = await readGrid(tab);
	const { rows } = toRows(grid);
	const idxs = rows
		.map((r, i) => (want.has(r[idCol]) ? i : -1))
		.filter((i) => i !== -1)
		.sort((a, b) => b - a);
	if (idxs.length === 0) return 0;

	const ssId = await activeSpreadsheetId();
	const meta = await sheetsClient().spreadsheets.get({ spreadsheetId: ssId });
	const sheet = meta.data.sheets?.find((s) => s.properties?.title === tab);
	if (!sheet?.properties?.sheetId) {
		throw new Error(`Sheet tab "${tab}" not found in spreadsheet.`);
	}

	await sheetsClient().spreadsheets.batchUpdate({
		spreadsheetId: ssId,
		requestBody: {
			requests: idxs.map((idx) => ({
				deleteDimension: {
					range: {
						sheetId: sheet.properties?.sheetId ?? 0,
						dimension: "ROWS" as const,
						// Row 1 = header; data row `idx` sits at spreadsheet row idx + 2.
						startIndex: idx + 1,
						endIndex: idx + 2,
					},
				},
			})),
		},
	});
	return idxs.length;
}
