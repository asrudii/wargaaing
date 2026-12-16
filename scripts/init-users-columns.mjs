/**
 * Tambah kolom yang kurang di tab `users` (idempoten, ADITIF).
 * Tab `users` versi awal cuma punya 5 kolom; alur registrasi warga butuh
 * status akun + klaim KK + jejak siapa yang menyetujui.
 * Jalankan sekali: node scripts/init-users-columns.mjs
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

// Urutan penting: kolom baru ditambahkan SETELAH kolom yang sudah ada.
const WAJIB = [
	"email",
	"nama",
	"role",
	"id_keluarga_terkait",
	"is_aktif",
	"status",
	"no_kk_klaim",
	"nik_klaim",
	"nama_klaim",
	"no_hp",
	"diperbarui_oleh",
	"dibuat_pada",
	"diperbarui_pada",
];

const cur = await sheets.spreadsheets.values.get({
	spreadsheetId,
	range: "users!1:1",
});
const ada = cur.data.values?.[0] ?? [];
console.log("kolom sekarang:", ada.join(", "));

const kurang = WAJIB.filter((k) => !ada.includes(k));
if (kurang.length === 0) {
	console.log("semua kolom sudah ada, tidak ada perubahan.");
	process.exit(0);
}

const baru = [...ada, ...kurang];
await sheets.spreadsheets.values.update({
	spreadsheetId,
	range: "users!1:1",
	valueInputOption: "RAW",
	requestBody: { values: [baru] },
});
console.log("kolom ditambahkan:", kurang.join(", "));

// Baris lama tidak punya `status`. is_aktif TRUE = akun yang sudah dipakai
// pengurus, jadi tandai aktif supaya gate tidak mendadak menutup akses mereka.
const all = await sheets.spreadsheets.values.get({
	spreadsheetId,
	range: "users",
});
const rows = all.data.values ?? [];
const h = rows[0];
const iStatus = h.indexOf("status");
const iAktif = h.indexOf("is_aktif");
const updates = [];
for (let i = 1; i < rows.length; i++) {
	const r = rows[i];
	if (!r[0]) continue;
	if ((r[iStatus] ?? "") === "") {
		const aktif = String(r[iAktif] ?? "").toUpperCase() === "TRUE";
		updates.push({
			range: `users!${String.fromCharCode(65 + iStatus)}${i + 1}`,
			values: [[aktif ? "aktif" : "pending"]],
		});
	}
}
if (updates.length > 0) {
	await sheets.spreadsheets.values.batchUpdate({
		spreadsheetId,
		requestBody: { valueInputOption: "RAW", data: updates },
	});
	console.log(`status diisi untuk ${updates.length} baris lama.`);
} else {
	console.log("tidak ada baris lama yang perlu diisi status.");
}
