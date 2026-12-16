/**
 * Periksa spreadsheet calon RT baru — READ ONLY, tak mengubah apa pun.
 * node --env-file=.env scripts/cek-target.mjs <spreadsheet_id>
 */
import { google } from "googleapis";

const ID = process.argv[2];
if (!ID) {
	console.error(
		"Pakai: node --env-file=.env scripts/cek-target.mjs <spreadsheet_id>",
	);
	process.exit(1);
}
const SA = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const auth = new google.auth.JWT({
	email: SA,
	key: Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64, "base64").toString(
		"utf8",
	),
	scopes: [
		"https://www.googleapis.com/auth/spreadsheets.readonly",
		"https://www.googleapis.com/auth/drive.readonly",
	],
});
const sheets = google.sheets({ version: "v4", auth });
const drive = google.drive({ version: "v3", auth });

let meta;
try {
	meta = await sheets.spreadsheets.get({ spreadsheetId: ID });
} catch (e) {
	console.log(`TIDAK BISA DIBUKA: ${e.code} ${e.message}`);
	console.log(`→ share ke ${SA} sebagai Editor`);
	process.exit(2);
}
console.log(`judul : ${meta.data.properties.title}`);

try {
	const f = await drive.files.get({
		fileId: ID,
		fields: "owners(emailAddress),capabilities(canEdit)",
	});
	console.log(`owner : ${f.data.owners?.[0]?.emailAddress ?? "?"}`);
	console.log(`SA bisa edit: ${f.data.capabilities?.canEdit}`);
} catch (e) {
	console.log(`drive.files.get: ${e.code} ${e.message}`);
}

const tabs = (meta.data.sheets ?? []).map((s) => s.properties.title);
console.log(`tabs  : ${tabs.join(", ")}`);
const res = await sheets.spreadsheets.values.batchGet({
	spreadsheetId: ID,
	ranges: tabs.map((t) => `${t}!A1:C5`),
});
let isi = 0;
(res.data.valueRanges ?? []).forEach((vr, i) => {
	const n = (vr.values ?? []).length;
	if (n > 0) console.log(`  ${tabs[i]}: ${n} baris terisi (A1:C5)`);
	if (n > 1) isi++;
});
console.log(
	isi === 0
		? "\nKOSONG — aman dipakai."
		: `\nADA DATA di ${isi} tab — jangan dipakai.`,
);
