/**
 * Bikin tab `dokumen` + header-nya, kalau belum ada.
 *
 * Idempoten dan ADITIF: tidak menyentuh tab lain, tidak menulis apa pun kalau
 * tab sudah ada. Jalankan sekali per spreadsheet:
 *
 *   node scripts/init-dokumen-tab.mjs                  → pakai SPREADSHEET_ID di .env
 *   node scripts/init-dokumen-tab.mjs <spreadsheet_id>  → sasaran eksplisit
 *
 * PAGAR: menolak berjalan kalau sasarannya spreadsheet PRODUKSI dan tidak
 * diminta eksplisit. Skrip yang menulis ke sheet harus selalu menolak produksi
 * secara default (pelajaran dari skrip hapus-akun).
 */
import fs from "node:fs";
import { google } from "googleapis";

/** Sheet PRODUKSI — jangan pernah jadi sasaran default. */
const PRODUKSI = "166ZSh1_62RKlILNOCAcRY2T4vw_tMXyENSDDE61tr5c";

const HEADERS = [
	"id_dokumen",
	"judul",
	"deskripsi",
	"kategori",
	"nama_file",
	"tipe_file",
	"ukuran_bytes",
	"kunci_objek",
	"visibilitas",
	"id_rt",
	"diunggah_oleh",
	"diunggah_pada",
	"jumlah_unduhan",
	"is_aktif",
];

const TAB = "dokumen";

const env = Object.fromEntries(
	fs
		.readFileSync(new URL("../.env", import.meta.url), "utf8")
		.split("\n")
		.filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
		.map((l) => {
			const i = l.indexOf("=");
			return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
		}),
);

const target = process.argv[2] || env.SPREADSHEET_ID;
if (!target) {
	console.error("Tidak ada spreadsheet sasaran.");
	process.exit(1);
}
if (target === PRODUKSI && !process.argv.includes("--ya-produksi")) {
	console.error(
		`MENOLAK: ${target} adalah spreadsheet PRODUKSI.\n` +
			"Skrip init tab tidak boleh jalan di produksi tanpa perintah eksplisit.\n" +
			"Kalau memang niat: tambahkan --ya-produksi",
	);
	process.exit(1);
}
if (target === PRODUKSI) {
	console.warn("!! sasaran PRODUKSI (dikonfirmasi lewat --ya-produksi)");
}

const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

const tabAda = async (nama) => {
	const meta = await sheets.spreadsheets.get({ spreadsheetId: target });
	return (meta.data.sheets ?? []).some((s) => s.properties?.title === nama);
};

const main = async () => {
	console.log(`sasaran: ${target}`);

	if (await tabAda(TAB)) {
		// Tab sudah ada: pastikan kolom yang kurang ditambahkan di KANAN, jangan
		// timpa header lama (kolom yang sudah ada tak boleh bergeser).
		const res = await sheets.spreadsheets.values.get({
			spreadsheetId: target,
			range: `${TAB}!A1:Z1`,
		});
		const ada = (res.data.values?.[0] ?? []).map((v) => String(v).trim());
		const kurang = HEADERS.filter((h) => !ada.includes(h));
		if (kurang.length === 0) {
			console.log(`tab "${TAB}" sudah ada dan lengkap (${ada.length} kolom) — tidak diubah.`);
			return;
		}
		await sheets.spreadsheets.values.update({
			spreadsheetId: target,
			range: `${TAB}!A1`,
			valueInputOption: "RAW",
			requestBody: { values: [[...ada, ...kurang]] },
		});
		console.log(`tab "${TAB}" sudah ada; kolom ditambahkan di kanan: ${kurang.join(", ")}`);
		return;
	}

	await sheets.spreadsheets.batchUpdate({
		spreadsheetId: target,
		requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] },
	});
	await sheets.spreadsheets.values.update({
		spreadsheetId: target,
		range: `${TAB}!A1`,
		valueInputOption: "RAW",
		requestBody: { values: [HEADERS] },
	});
	console.log(`tab "${TAB}" dibuat dengan ${HEADERS.length} kolom.`);
};

main().catch((e) => {
	console.error("GAGAL:", e.message);
	process.exit(1);
});
