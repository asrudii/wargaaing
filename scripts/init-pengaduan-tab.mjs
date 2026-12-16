/**
 * Bikin tab `pengaduan` + baris header kalau belum ada. Idempoten, ADITIF:
 * tidak menyentuh tab lain, tidak menulis apa pun kalau tab sudah ada.
 * Jalankan sekali: node scripts/init-pengaduan-tab.mjs
 */
import fs from "node:fs";
import { google } from "googleapis";

const env = Object.fromEntries(
	fs
		.readFileSync(new URL("../.env", import.meta.url), "utf8")
		.split("\n")
		.filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
		.map((l) => {
			const i = l.indexOf("=");
			return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
		}),
);

const TAB = "pengaduan";
const HEADERS = [
	"id_pengaduan",
	"nomor_tiket",
	"nama_pelapor",
	"no_hp_pelapor",
	"kategori",
	"urgensi",
	"lokasi",
	"isi_aduan",
	"status_aduan",
	"catatan_pengurus",
	"ditangani_oleh",
	"dibuat_pada",
	"diperbarui_pada",
	"diperbarui_oleh",
];

const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });
const spreadsheetId = env.SPREADSHEET_ID;

const meta = await sheets.spreadsheets.get({ spreadsheetId });
const existing = meta.data.sheets.map((s) => s.properties.title);
console.log("tab yang ada:", existing.join(", "));

if (existing.includes(TAB)) {
	const cur = await sheets.spreadsheets.values.get({
		spreadsheetId,
		range: `${TAB}!1:1`,
	});
	console.log(
		`tab "${TAB}" SUDAH ADA, header:`,
		cur.data.values?.[0] ?? "(kosong)",
	);
	process.exit(0);
}

await sheets.spreadsheets.batchUpdate({
	spreadsheetId,
	requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] },
});
await sheets.spreadsheets.values.update({
	spreadsheetId,
	range: `${TAB}!A1`,
	valueInputOption: "RAW",
	requestBody: { values: [HEADERS] },
});
console.log(`tab "${TAB}" dibuat, ${HEADERS.length} kolom header ditulis.`);
