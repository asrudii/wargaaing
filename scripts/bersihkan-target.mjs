/**
 * Kosongkan spreadsheet salinan supaya bisa dipakai sebagai RT baru.
 *
 *   node --env-file=.env scripts/bersihkan-target.mjs <spreadsheet_id> [--tulis]
 *
 * Tanpa --tulis = dry run.
 *
 * Kenapa perlu: spreadsheet dibuat lewat "Make a copy" dari RT yang sudah
 * jalan, jadi ikut terbawa data warga (NIK/no_kk), akun, DAN isi tab
 * `pengaturan` — termasuk ai_api_key. Pengurus RT baru punya akses Editor ke
 * spreadsheet-nya sendiri, jadi kunci itu harus hilang sebelum dipakai.
 *
 * Yang dilakukan:
 *  - Baris data (baris 2 ke bawah) di semua tab data → dikosongkan, header tetap.
 *  - Tab `users` & `rt` → DIHAPUS. Keduanya global (tinggal di registry);
 *    salinan di spreadsheet tenant cuma jebakan — orang mengeditnya dan tak
 *    terjadi apa-apa.
 *
 * Header tidak disentuh: itu yang membuat struktur RT baru identik dengan
 * RT lama tanpa menyalin satu baris data pun.
 */

import { google } from "googleapis";

const ID = process.argv[2];
const TULIS = process.argv.includes("--tulis");
if (!ID) {
	console.error(
		"Pakai: node --env-file=.env scripts/bersihkan-target.mjs <spreadsheet_id> [--tulis]",
	);
	process.exit(1);
}

const REGISTRY_ID =
	process.env.REGISTRY_SPREADSHEET_ID?.trim() ||
	process.env.SPREADSHEET_ID?.trim();
if (ID === REGISTRY_ID) {
	console.error(
		"TOLAK: itu spreadsheet yang sedang dipakai produksi. Skrip ini menghapus data.",
	);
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

/** Tab global — tinggal di registry, bukan di spreadsheet tenant. */
const TAB_GLOBAL = new Set(["users", "rt"]);

const meta = await sheets.spreadsheets.get({ spreadsheetId: ID });
console.log(`spreadsheet: ${meta.data.properties.title}`);
console.log(`mode       : ${TULIS ? "TULIS" : "dry run"}\n`);

const tabs = (meta.data.sheets ?? []).map((s) => ({
	title: s.properties.title,
	id: s.properties.sheetId,
	rows: s.properties.gridProperties?.rowCount ?? 1000,
}));

const dataTabs = tabs.filter((t) => !TAB_GLOBAL.has(t.title));
const globalTabs = tabs.filter((t) => TAB_GLOBAL.has(t.title));

// Hitung dulu apa yang akan hilang, supaya dry run informatif.
const isi = await sheets.spreadsheets.values.batchGet({
	spreadsheetId: ID,
	ranges: dataTabs.map((t) => `${t.title}!A:A`),
});
(isi.data.valueRanges ?? []).forEach((vr, i) => {
	const n = Math.max(0, (vr.values ?? []).length - 1);
	console.log(
		`  ${dataTabs[i].title.padEnd(12)} ${n} baris data ${n > 0 ? "→ dikosongkan" : "(sudah kosong)"}`,
	);
});
for (const t of globalTabs)
	console.log(`  ${t.title.padEnd(12)} → TAB DIHAPUS`);

if (!TULIS) {
	console.log("\nDry run. Jalankan ulang dengan --tulis untuk menerapkan.");
	process.exit(0);
}

// 1. Kosongkan baris data, header (baris 1) tetap.
await sheets.spreadsheets.values.batchClear({
	spreadsheetId: ID,
	requestBody: { ranges: dataTabs.map((t) => `${t.title}!2:${t.rows}`) },
});
console.log(`\n${dataTabs.length} tab dikosongkan (header tetap)`);

// 2. Hapus tab global.
if (globalTabs.length > 0) {
	await sheets.spreadsheets.batchUpdate({
		spreadsheetId: ID,
		requestBody: {
			requests: globalTabs.map((t) => ({ deleteSheet: { sheetId: t.id } })),
		},
	});
	console.log(`tab dihapus: ${globalTabs.map((t) => t.title).join(", ")}`);
}

console.log("\nSelesai. Verifikasi: scripts/cek-target.mjs");
