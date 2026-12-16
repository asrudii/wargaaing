/**
 * Migrasi spreadsheet live ke multi-tenant. Idempotent — aman diulang.
 *
 *   node --env-file=.env scripts/migrasi-tenant.mjs [--tulis]
 *
 * Tanpa --tulis = dry run: cetak rencana, tak mengubah apa pun.
 *
 * Yang dilakukan:
 *  1. Tambah kolom `id_rt` di tab `users` (kalau belum ada).
 *  2. Isi `id_rt` semua akun yang masih kosong dengan RT existing (NEXT_PUBLIC_RT).
 *  3. Bikin tab `rt` (registry) + daftarkan RT existing yang menunjuk ke
 *     spreadsheet ini sendiri.
 *
 * Tidak menghapus, tidak memindah, tidak menyentuh data warga.
 */

import { google } from "googleapis";

const TULIS = process.argv.includes("--tulis");
const ID = process.env.SPREADSHEET_ID?.trim();
const RT = (process.env.NEXT_PUBLIC_RT ?? "").trim();
const RW = (process.env.NEXT_PUBLIC_RW ?? "").trim();
const KEL = (process.env.NEXT_PUBLIC_KELURAHAN ?? "").trim();
if (!ID || !RT) {
	console.error("SPREADSHEET_ID & NEXT_PUBLIC_RT wajib ada di .env");
	process.exit(1);
}

const auth = new google.auth.JWT({
	email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64, "base64").toString(
		"utf8",
	),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

const REGISTRY_HEADER = [
	"id_rt",
	"nama_rt",
	"rw",
	"kelurahan",
	"spreadsheet_id",
	"is_aktif",
	"dibuat_pada",
];

/** A, B, ... Z, AA — untuk range A1. */
const kolomA1 = (i) => {
	let s = "";
	let n = i;
	do {
		s = String.fromCharCode(65 + (n % 26)) + s;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return s;
};

const langkah = [];
const catat = (t) => {
	langkah.push(t);
	console.log(`  ${TULIS ? "→" : "(dry)"} ${t}`);
};

async function main() {
	const meta = await sheets.spreadsheets.get({ spreadsheetId: ID });
	const tabs = (meta.data.sheets ?? []).map((s) => s.properties.title);
	console.log(`spreadsheet: ${meta.data.properties.title}`);
	console.log(`RT existing: ${RT} / RW ${RW} / ${KEL}\n`);

	// --- 1 & 2: kolom id_rt di users ---
	const users = await sheets.spreadsheets.values.get({
		spreadsheetId: ID,
		range: "users",
	});
	const grid = users.data.values ?? [];
	const header = grid[0] ?? [];
	let iIdRt = header.indexOf("id_rt");

	if (iIdRt === -1) {
		iIdRt = header.length;
		catat(`tambah header users.id_rt di kolom ${kolomA1(iIdRt)}`);
		if (TULIS) {
			await sheets.spreadsheets.values.update({
				spreadsheetId: ID,
				range: `users!${kolomA1(iIdRt)}1`,
				valueInputOption: "RAW",
				requestBody: { values: [["id_rt"]] },
			});
		}
	} else {
		console.log(`  ok  users.id_rt sudah ada (kolom ${kolomA1(iIdRt)})`);
	}

	const body = grid.slice(1);
	const kosong = body
		.map((r, i) => ({ baris: i + 2, nilai: String(r[iIdRt] ?? "").trim() }))
		.filter((r) => !r.nilai);
	if (kosong.length > 0) {
		catat(
			`isi id_rt="${RT}" untuk ${kosong.length} akun (baris ${kosong.map((k) => k.baris).join(", ")})`,
		);
		if (TULIS) {
			await sheets.spreadsheets.values.batchUpdate({
				spreadsheetId: ID,
				requestBody: {
					valueInputOption: "RAW",
					data: kosong.map((k) => ({
						range: `users!${kolomA1(iIdRt)}${k.baris}`,
						values: [[RT]],
					})),
				},
			});
		}
	} else {
		console.log(`  ok  semua akun sudah punya id_rt`);
	}

	// --- 3: tab rt (registry) ---
	if (!tabs.includes("rt")) {
		catat("bikin tab `rt` + header registry");
		if (TULIS) {
			await sheets.spreadsheets.batchUpdate({
				spreadsheetId: ID,
				requestBody: {
					requests: [{ addSheet: { properties: { title: "rt" } } }],
				},
			});
			await sheets.spreadsheets.values.update({
				spreadsheetId: ID,
				range: "rt!A1",
				valueInputOption: "RAW",
				requestBody: { values: [REGISTRY_HEADER] },
			});
		}
	} else {
		console.log("  ok  tab `rt` sudah ada");
	}

	const rtRows =
		TULIS || tabs.includes("rt")
			? ((
					await sheets.spreadsheets.values
						.get({ spreadsheetId: ID, range: "rt" })
						.catch(() => null)
				)?.data.values ?? [])
			: [];
	const rtHeader = rtRows[0] ?? REGISTRY_HEADER;
	const iId = rtHeader.indexOf("id_rt");
	const adaRt =
		iId !== -1 &&
		rtRows.slice(1).some(
			(r) =>
				String(r[iId] ?? "")
					.trim()
					.toLowerCase() === RT.toLowerCase(),
		);

	if (!adaRt) {
		catat(`daftarkan RT existing "${RT}" → spreadsheet ini sendiri`);
		if (TULIS) {
			await sheets.spreadsheets.values.append({
				spreadsheetId: ID,
				range: "rt",
				valueInputOption: "RAW",
				insertDataOption: "INSERT_ROWS",
				requestBody: {
					values: [[RT, RT, RW, KEL, ID, "TRUE", new Date().toISOString()]],
				},
			});
		}
	} else {
		console.log(`  ok  RT "${RT}" sudah terdaftar di registry`);
	}

	console.log(
		`\n${langkah.length === 0 ? "Tak ada yang perlu diubah." : TULIS ? `${langkah.length} perubahan diterapkan.` : `${langkah.length} perubahan menunggu. Jalankan ulang dengan --tulis.`}`,
	);
}

main().catch((e) => {
	console.error(e?.message ?? e);
	process.exit(1);
});
