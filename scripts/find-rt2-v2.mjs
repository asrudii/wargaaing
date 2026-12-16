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
		"https://www.googleapis.com/auth/drive",
	],
});
const drive = google.drive({ version: "v3", auth });

// Try with includeItemsFromAllDrives
console.log("=== Try 1: includeItemsFromAllDrives ===");
try {
	const res = await drive.files.list({
		q: "mimeType='application/vnd.google-apps.spreadsheet'",
		fields: "files(id, name, modifiedTime, sharedWithMeTime)",
		orderBy: "modifiedTime desc",
		includeItemsFromAllDrives: true,
		supportsAllDrives: true,
		corpora: "allDrives",
	});
	for (const f of res.data.files) {
		console.log(`  ${f.name} → ${f.id} | ${f.modifiedTime}`);
	}
} catch (e) {
	console.log("  Error:", e.message);
}

// Try without query filter
console.log("\n=== Try 2: all files, no filter ===");
try {
	const res = await drive.files.list({
		fields: "files(id, name, mimeType)",
		orderBy: "modifiedTime desc",
		pageSize: 20,
		includeItemsFromAllDrives: true,
		supportsAllDrives: true,
	});
	for (const f of res.data.files) {
		if (
			f.mimeType?.includes("spreadsheet") ||
			f.name?.toLowerCase().includes("warga")
		) {
			console.log(`  ${f.name} → ${f.id} | ${f.mimeType}`);
		}
	}
} catch (e) {
	console.log("  Error:", e.message);
}

// Try sharedWithMe
console.log("\n=== Try 3: sharedWithMe ===");
try {
	const res = await drive.files.list({
		q: "sharedWithMe=true",
		fields: "files(id, name, mimeType, modifiedTime)",
		orderBy: "modifiedTime desc",
		includeItemsFromAllDrives: true,
		supportsAllDrives: true,
	});
	for (const f of res.data.files) {
		console.log(`  ${f.name} → ${f.id} | ${f.mimeType} | ${f.modifiedTime}`);
	}
} catch (e) {
	console.log("  Error:", e.message);
}
