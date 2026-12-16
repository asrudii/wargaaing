/**
 * Tambah kolom `email_pemohon` ke tab `surat` (idempoten, ADITIF).
 * Surat sekarang milik sebuah AKUN, bukan siapa pun yang tahu No. KK.
 * Jalankan sekali: node scripts/init-surat-email-kolom.mjs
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

const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });
const spreadsheetId = env.SPREADSHEET_ID;

const cur = await sheets.spreadsheets.values.get({
	spreadsheetId,
	range: "surat!1:1",
});
const ada = cur.data.values?.[0] ?? [];
if (ada.includes("email_pemohon")) {
	console.log("kolom email_pemohon sudah ada, tidak ada perubahan.");
	process.exit(0);
}
await sheets.spreadsheets.values.update({
	spreadsheetId,
	range: "surat!1:1",
	valueInputOption: "RAW",
	requestBody: { values: [[...ada, "email_pemohon"]] },
});
console.log(`kolom email_pemohon ditambahkan (jadi ${ada.length + 1} kolom).`);
