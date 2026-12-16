/**
 * Bikin tab `surat` + `nomor_surat` beserta header, kalau belum ada.
 * Idempoten dan ADITIF: tidak menyentuh tab lain, tidak menulis apa pun
 * kalau tab sudah ada. Jalankan sekali: node scripts/init-surat-tab.mjs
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

const TABS = {
	surat: [
		"id_surat",
		"nomor_tiket",
		"jenis_surat",
		"status_surat",
		"nomor_surat",
		"kode_verifikasi",
		"id_keluarga",
		"no_kk",
		"nama_pemohon",
		"nik_pemohon",
		"tempat_lahir",
		"tanggal_lahir",
		"jenis_kelamin",
		"agama",
		"pekerjaan",
		"status_perkawinan",
		"kewarganegaraan",
		"alamat",
		"blok_gang",
		"rt",
		"rw",
		"kelurahan_desa",
		"kecamatan",
		"keperluan",
		"no_hp",
		"catatan_pengurus",
		"disetujui_oleh",
		"tanggal_terbit",
		"dibuat_pada",
		"diperbarui_pada",
		// Ditambahkan 1760d0d ("wajib akun warga") — 4 tempat memfilter
		// "surat milik saya" lewat kolom ini. Tanpa kolomnya, append()
		// membuang nilainya DIAM-DIAM dan surat tidak bisa ditemukan
		// pemiliknya. Sheet produksi sudah punya kolom ini.
		"email_pemohon",
	],
	// Ledger alokasi nomor: satu baris = satu nomor terpakai. Nomor urut
	// diturunkan dari nomor baris yang ditentukan server (PRD §4.4).
	nomor_surat: ["id_surat", "dialokasikan_pada"],
};

const meta = await sheets.spreadsheets.get({ spreadsheetId });
const ada = meta.data.sheets.map((s) => s.properties.title);
console.log("tab yang ada:", ada.join(", "));

for (const [tab, headers] of Object.entries(TABS)) {
	if (ada.includes(tab)) {
		console.log(`tab "${tab}" sudah ada, dilewati.`);
		continue;
	}
	await sheets.spreadsheets.batchUpdate({
		spreadsheetId,
		requestBody: {
			requests: [{ addSheet: { properties: { title: tab } } }],
		},
	});
	await sheets.spreadsheets.values.update({
		spreadsheetId,
		range: `${tab}!A1`,
		valueInputOption: "RAW",
		requestBody: { values: [headers] },
	});
	console.log(`tab "${tab}" dibuat, ${headers.length} kolom header ditulis.`);
}
