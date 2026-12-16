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
	scopes: [
		"https://www.googleapis.com/auth/spreadsheets",
		"https://www.googleapis.com/auth/drive.metadata.readonly",
	],
});
const sheets = google.sheets({ version: "v4", auth });
const drive = google.drive({ version: "v3", auth });

const MGMT_ID = env.SPREADSHEET_ID;

async function main() {
	// List all spreadsheets accessible by SA
	console.log("=== All spreadsheets accessible by SA ===");
	const fileList = await drive.files.list({
		q: "mimeType='application/vnd.google-apps.spreadsheet'",
		fields: "files(id, name, modifiedTime)",
		orderBy: "modifiedTime desc",
	});
	for (const f of fileList.data.files) {
		console.log(`  ${f.name} → ${f.id} | ${f.modifiedTime}`);
	}

	// Read management spreadsheet tabs + row counts
	console.log("\n=== MANAGEMENT spreadsheet tabs ===");
	const mgmtMeta = await sheets.spreadsheets.get({ spreadsheetId: MGMT_ID });
	for (const s of mgmtMeta.data.sheets) {
		const title = s.properties.title;
		const res = await sheets.spreadsheets.values.get({
			spreadsheetId: MGMT_ID,
			range: `${title}!A1:Z3`,
		});
		const rows = (res.data.values || []).length;
		const headerPreview = (res.data.values?.[0] || []).slice(0, 5).join(", ");
		console.log(`  ${title} | rows: ${rows} | header: ${headerPreview}`);
	}

	// Read registry
	console.log("\n=== REGISTRY (tab rt) ===");
	const reg = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "rt",
	});
	for (const row of reg.data.values || []) {
		console.log("  ", row);
	}

	// Read keluarga & warga data from management (RT 2 data)
	console.log("\n=== MANAGEMENT keluarga (first 5 rows) ===");
	const kel = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "keluarga!A1:Z5",
	});
	for (const row of kel.data.values || []) {
		console.log("  ", row.slice(0, 8));
	}

	console.log("\n=== MANAGEMENT warga (first 5 rows) ===");
	const wrg = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "warga!A1:Z5",
	});
	for (const row of wrg.data.values || []) {
		console.log("  ", row.slice(0, 8));
	}

	console.log("\n=== MANAGEMENT users (first 5 rows) ===");
	const usr = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "users!A1:Z5",
	});
	for (const row of usr.data.values || []) {
		console.log("  ", row);
	}

	console.log("\n=== MANAGEMENT pengaturan (first 5 rows) ===");
	const set = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "pengaturan!A1:Z5",
	});
	for (const row of set.data.values || []) {
		console.log("  ", row);
	}
}

main().catch((e) => {
	console.error(e.message);
	process.exit(1);
});
