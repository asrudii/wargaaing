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
const drive = google.drive({ version: "v3", auth });
const sheets = google.sheets({ version: "v4", auth });

console.log("=== All spreadsheets accessible by SA ===");
const res = await drive.files.list({
	q: "mimeType='application/vnd.google-apps.spreadsheet'",
	fields: "files(id, name, modifiedTime)",
	orderBy: "modifiedTime desc",
});
for (const f of res.data.files) {
	console.log(`  ${f.name} → ${f.id} | ${f.modifiedTime}`);
}

// Also check if data-warga-rt-2 is now accessible
const rt2 = res.data.files.find(
	(f) =>
		f.name.toLowerCase().includes("rt-2") ||
		f.name.toLowerCase().includes("rt 2"),
);
if (rt2) {
	console.log(`\n=== data-warga-rt-2 found! ===`);
	console.log(`  ID: ${rt2.id}`);
	console.log(`  Checking tabs...`);
	const meta = await sheets.spreadsheets.get({ spreadsheetId: rt2.id });
	for (const s of meta.data.sheets) {
		console.log(`  tab: ${s.properties.title}`);
	}
} else {
	console.log("\n!!! data-warga-rt-2 NOT FOUND in SA-accessible files");
	console.log("Available files:");
	for (const f of res.data.files) {
		console.log(`  - ${f.name}`);
	}
}
