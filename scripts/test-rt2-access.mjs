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
const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

try {
	const meta = await sheets.spreadsheets.get({ spreadsheetId: RT2_ID });
	console.log("=== data-warga-rt-2 accessible! ===");
	console.log("Title:", meta.data.properties?.title);
	console.log("Tabs:");
	for (const s of meta.data.sheets) {
		console.log("  -", s.properties.title, "| sheetId:", s.properties.sheetId);
	}
} catch (e) {
	console.error("Error:", e.code, e.message);
}
