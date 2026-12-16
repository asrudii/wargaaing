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

const RT2_ID = "1_eZvf4BdD5SiDbo4Zo0NtLNcQ3sbnCeJeznQvzVvc7Y";
const MGMT_ID = env.SPREADSHEET_ID;
const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

// Cek isi tiap tab di data-warga-rt-2
console.log("=== data-warga-rt-2 tab contents ===");
const rt2Meta = await sheets.spreadsheets.get({ spreadsheetId: RT2_ID });
for (const s of rt2Meta.data.sheets) {
	const title = s.properties.title;
	const res = await sheets.spreadsheets.values.get({
		spreadsheetId: RT2_ID,
		range: `${title}!A1:Z3`,
	});
	const vals = res.data.values || [];
	console.log("tab:", title, "| rows:", vals.length);
	if (vals.length > 0) {
		console.log("  header:", (vals[0] || []).slice(0, 10).join(", "));
		if (vals.length > 1)
			console.log("  row1:", (vals[1] || []).slice(0, 5).join(", "));
	}
}

// Baca semua data keluarga + warga dari management (RT 02 data)
console.log("\n=== MANAGEMENT keluarga (ALL rows) ===");
const kel = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "keluarga",
});
const kelRows = kel.data.values || [];
console.log("total rows (incl header):", kelRows.length);
console.log("header:", kelRows[0]?.join(", "));

console.log("\n=== MANAGEMENT warga (ALL rows) ===");
const wrg = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "warga",
});
const wrgRows = wrg.data.values || [];
console.log("total rows (incl header):", wrgRows.length);
console.log("header:", wrgRows[0]?.join(", "));

// Cek pengaturan tab di management vs rt2
console.log("\n=== MANAGEMENT pengaturan (ALL rows) ===");
const set = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "pengaturan",
});
const setRows = set.data.values || [];
console.log("total rows:", setRows.length);
for (const r of setRows) console.log("  ", r);

console.log("\n=== MANAGEMENT pengaduan (ALL rows) ===");
const pg = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "pengaduan",
});
console.log("total rows:", (pg.data.values || []).length);

console.log("\n=== MANAGEMENT surat (ALL rows) ===");
const sr = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "surat",
});
console.log("total rows:", (sr.data.values || []).length);

console.log("\n=== MANAGEMENT nomor_surat (ALL rows) ===");
const ns = await sheets.spreadsheets.values.get({
	spreadsheetId: MGMT_ID,
	range: "nomor_surat",
});
console.log("total rows:", (ns.data.values || []).length);
