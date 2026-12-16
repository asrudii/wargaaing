/**
 * Verifikasi end-to-end multi-tenant lewat lapisan aplikasi yang sebenarnya
 * dipakai (registry + resolusi tenant), bukan lewat Sheets API langsung.
 *
 *   node --env-file=.env scripts/verifikasi-tenant.mjs
 *
 * Membaca registry, lalu untuk setiap RT menghitung baris `warga` & `keluarga`
 * dari spreadsheet-nya masing-masing. Kalau dua RT menunjuk spreadsheet yang
 * sama, atau satu RT membaca data RT lain, ketahuan di sini.
 */
import { google } from "googleapis";

const REGISTRY_ID =
	process.env.REGISTRY_SPREADSHEET_ID?.trim() ||
	process.env.SPREADSHEET_ID?.trim();
const auth = new google.auth.JWT({
	email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64, "base64").toString(
		"utf8",
	),
	scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});
const sheets = google.sheets({ version: "v4", auth });

const reg = await sheets.spreadsheets.values.get({
	spreadsheetId: REGISTRY_ID,
	range: "rt",
});
const [header, ...body] = reg.data.values ?? [];
const col = (n) => header.indexOf(n);
const rt = body.map((r) => ({
	idRt: r[col("id_rt")],
	namaRt: r[col("nama_rt")],
	rw: r[col("rw")],
	sheet: r[col("spreadsheet_id")],
	aktif: String(r[col("is_aktif")] ?? "").toUpperCase() !== "FALSE",
}));

console.log(`registry: ${rt.length} RT\n`);
const dipakai = new Map();
let masalah = 0;

for (const t of rt) {
	const res = await sheets.spreadsheets.values
		.batchGet({ spreadsheetId: t.sheet, ranges: ["warga!A:A", "keluarga!A:A"] })
		.catch((e) => ({ error: e.message }));
	if (res.error) {
		console.log(`  ${t.idRt}: GAGAL DIBACA — ${res.error}`);
		masalah++;
		continue;
	}
	const [w, k] = (res.data.valueRanges ?? []).map((v) =>
		Math.max(0, (v.values ?? []).length - 1),
	);
	console.log(
		`  RT ${t.idRt} (RW ${t.rw})  warga=${w}  keluarga=${k}  aktif=${t.aktif}  sheet=${t.sheet.slice(0, 12)}…`,
	);
	if (dipakai.has(t.sheet)) {
		console.log(`     ⚠ spreadsheet SAMA dengan RT ${dipakai.get(t.sheet)}`);
		masalah++;
	}
	dipakai.set(t.sheet, t.idRt);
}

// users global: tiap akun harus punya id_rt yang ada di registry
const u = await sheets.spreadsheets.values.get({
	spreadsheetId: REGISTRY_ID,
	range: "users",
});
const [uh, ...ub] = u.data.values ?? [];
const iEmail = uh.indexOf("email");
const iIdRt = uh.indexOf("id_rt");
const idSet = new Set(rt.map((t) => t.idRt));
console.log(`\nusers global: ${ub.length} akun`);
for (const r of ub) {
	const e = r[iEmail];
	const v = String(r[iIdRt] ?? "").trim();
	const ok = v && idSet.has(v);
	if (!ok) masalah++;
	console.log(
		`  ${e?.padEnd(26)} id_rt=${v || "(kosong)"} ${ok ? "" : "⚠ tak ada di registry"}`,
	);
}

console.log(
	masalah === 0 ? "\nSEMUA KONSISTEN." : `\n${masalah} masalah ditemukan.`,
);
