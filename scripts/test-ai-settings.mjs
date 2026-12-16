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

const MGMT_ID = env.SPREADSHEET_ID;
const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

// Simulasi readMap() dengan registrySpreadsheetId()
const id = MGMT_ID; // registry = SPREADSHEET_ID (management)
console.log("Reading pengaturan from registry:", id);

const res = await sheets.spreadsheets.values.get({
	spreadsheetId: id,
	range: "pengaturan",
	valueRenderOption: "UNFORMATTED_VALUE",
	dateTimeRenderOption: "FORMATTED_STRING",
});
const rows = (res.data.values || []).slice(1);
const map = new Map();
for (const r of rows) {
	if (r[0]) map.set(String(r[0]), r[1] != null ? String(r[1]) : "");
}

console.log("AI config from pengaturan:");
console.log(
	"  ai_base_url:",
	map.get("ai_base_url") || env.AI_BASE_URL || "(empty)",
);
console.log(
	"  ai_model:",
	map.get("ai_model") || env.AI_VISION_MODEL || "(empty)",
);
console.log(
	"  ai_api_key:",
	map.get("ai_api_key")
		? "***set***"
		: env.AI_API_KEY
			? "***env***"
			: "(empty)",
);
console.log(
	"  source:",
	map.get("ai_base_url") && map.get("ai_api_key") ? "default" : "none",
);
