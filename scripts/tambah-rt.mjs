/**
 * Daftarkan RT baru: isi struktur tab ke spreadsheet KOSONG buatan Udi, lalu
 * catat di registry.
 *
 * Pakai:
 *   node --env-file=.env scripts/tambah-rt.mjs <id_rt> "<nama_rt>" <rw> "<kelurahan>" <spreadsheet_id>
 *
 * Contoh:
 *   node --env-file=.env scripts/tambah-rt.mjs 01 "RT 01" 03 "Cikalong" 1AbC...
 *
 * Kenapa spreadsheet dibuat MANUAL, bukan oleh skrip: service account punya
 * kuota Drive 0 byte, jadi tak bisa memiliki berkas —
 * `drive.files.create` → 403 "storage quota has been exceeded". Terbukti dari
 * probe langsung, bukan dugaan. Efek sampingnya justru bagus: pemilik berkas
 * tetap akun Udi, jadi mencabut kunci SA tidak membuat data yatim.
 *
 * Langkah manual (3 klik, sekali per RT):
 *   1. sheets.new  → bikin spreadsheet KOSONG
 *   2. Share ke GOOGLE_SERVICE_ACCOUNT_EMAIL sebagai Editor
 *   3. Salin ID dari URL: /spreadsheets/d/<ID>/edit
 *
 * JANGAN pakai "Make a copy" dari spreadsheet yang sudah berisi: salinan itu
 * membawa data warga RT lama ke RT baru. Skrip ini menolak spreadsheet yang
 * sudah punya baris data justru untuk mencegah itu.
 *
 * Struktur tab & header dibaca dari spreadsheet yang sudah jalan — HANYA baris
 * header. Tak ada satu baris data pun yang disalin.
 *
 * Idempotent: id_rt yang sudah terdaftar ditolak, bukan didobel.
 */

import { google } from "googleapis";

const [idRt, namaRt, rw = "", kelurahan = "", sheetBaru = ""] =
	process.argv.slice(2);
if (!idRt || !namaRt || !sheetBaru) {
	console.error(
		'Pakai: node --env-file=.env scripts/tambah-rt.mjs <id_rt> "<nama_rt>" <rw> "<kelurahan>" <spreadsheet_id>',
	);
	process.exit(1);
}

const REGISTRY_ID =
	process.env.REGISTRY_SPREADSHEET_ID?.trim() ||
	process.env.SPREADSHEET_ID?.trim();
const TEMPLATE_ID =
	process.env.TEMPLATE_SPREADSHEET_ID?.trim() ||
	process.env.SPREADSHEET_ID?.trim();
const SA_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
if (!REGISTRY_ID || !TEMPLATE_ID) {
	console.error("SPREADSHEET_ID wajib diset di .env");
	process.exit(1);
}

// Spreadsheet RT baru TIDAK boleh sama dengan registry/template: id_rt baru akan
// menunjuk ke data RT lama, dan dua RT membaca-menulis baris yang sama.
if (sheetBaru === REGISTRY_ID || sheetBaru === TEMPLATE_ID) {
	console.error(
		"Spreadsheet RT baru tidak boleh sama dengan spreadsheet yang sudah dipakai.\n" +
			"Bikin spreadsheet KOSONG baru (sheets.new), share ke SA, lalu ulangi.",
	);
	process.exit(1);
}

const auth = new google.auth.JWT({
	email: SA_EMAIL,
	key: Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64, "base64").toString(
		"utf8",
	),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

/** Tab global (ikut registry), tak ikut ke spreadsheet RT. */
const TAB_GLOBAL = new Set(["users", "rt"]);

const REGISTRY_HEADER = [
	"id_rt",
	"nama_rt",
	"rw",
	"kelurahan",
	"spreadsheet_id",
	"is_aktif",
	"dibuat_pada",
];

/** Nama tab + baris header dari spreadsheet template. */
async function bacaStruktur() {
	const meta = await sheets.spreadsheets.get({ spreadsheetId: TEMPLATE_ID });
	const judul = (meta.data.sheets ?? [])
		.map((s) => s.properties?.title)
		.filter((t) => t && !TAB_GLOBAL.has(t));
	if (judul.length === 0) {
		throw new Error(`Template ${TEMPLATE_ID} tidak punya tab data.`);
	}
	const res = await sheets.spreadsheets.values.batchGet({
		spreadsheetId: TEMPLATE_ID,
		ranges: judul.map((t) => `${t}!1:1`),
	});
	const struktur = [];
	(res.data.valueRanges ?? []).forEach((vr, i) => {
		const header = vr.values?.[0] ?? [];
		if (header.length > 0) struktur.push({ tab: judul[i], header });
	});
	return struktur;
}

/**
 * Spreadsheet tujuan harus bisa diakses SA dan masih kosong.
 * Mengembalikan metadata tab yang sudah ada.
 */
async function periksaTujuan() {
	let meta;
	try {
		meta = await sheets.spreadsheets.get({ spreadsheetId: sheetBaru });
	} catch (e) {
		if (e.code === 403 || e.code === 404) {
			throw new Error(
				`Tidak bisa membuka spreadsheet ${sheetBaru}.\n` +
					`Share dulu ke ${SA_EMAIL} sebagai Editor, lalu ulangi.`,
			);
		}
		throw e;
	}

	const tabs = (meta.data.sheets ?? []).map((s) => ({
		title: s.properties.title,
		id: s.properties.sheetId,
	}));

	// Tolak kalau ada baris data. Ini yang mencegah "Make a copy" dari
	// spreadsheet berisi terdaftar sebagai RT baru — data warga RT lama akan
	// muncul sebagai data RT baru.
	const res = await sheets.spreadsheets.values.batchGet({
		spreadsheetId: sheetBaru,
		ranges: tabs.map((t) => `${t.title}!A1:A3`),
	});
	const berisi = (res.data.valueRanges ?? [])
		.map((vr, i) => ({ tab: tabs[i].title, baris: (vr.values ?? []).length }))
		.filter((x) => x.baris > 1);
	if (berisi.length > 0) {
		throw new Error(
			`Spreadsheet ${sheetBaru} sudah berisi data: ` +
				`${berisi.map((b) => `${b.tab}(${b.baris}+ baris)`).join(", ")}.\n` +
				"Pakai spreadsheet KOSONG. Jangan 'Make a copy' — salinan membawa data warga RT lama.",
		);
	}
	return { judul: meta.data.properties.title, tabs };
}

async function pastikanTabRt() {
	const meta = await sheets.spreadsheets.get({ spreadsheetId: REGISTRY_ID });
	if (meta.data.sheets?.some((s) => s.properties?.title === "rt")) return;
	await sheets.spreadsheets.batchUpdate({
		spreadsheetId: REGISTRY_ID,
		requestBody: { requests: [{ addSheet: { properties: { title: "rt" } } }] },
	});
	await sheets.spreadsheets.values.update({
		spreadsheetId: REGISTRY_ID,
		range: "rt!A1",
		valueInputOption: "RAW",
		requestBody: { values: [REGISTRY_HEADER] },
	});
	console.log("tab `rt` dibuat di registry");
}

/** Baris registry yang sudah ada, untuk cek duplikat id_rt & spreadsheet_id. */
async function registryRows() {
	const res = await sheets.spreadsheets.values
		.get({ spreadsheetId: REGISTRY_ID, range: "rt" })
		.catch(() => null);
	const [header = [], ...body] = res?.data.values ?? [];
	return { header, body };
}

async function main() {
	await pastikanTabRt();

	const { header, body } = await registryRows();
	const iId = header.indexOf("id_rt");
	const iSheet = header.indexOf("spreadsheet_id");
	const sama = (a, b) =>
		String(a ?? "")
			.trim()
			.toLowerCase() === b.toLowerCase();
	if (iId !== -1 && body.some((r) => sama(r[iId], idRt))) {
		console.error(`id_rt "${idRt}" sudah ada di registry. Batal.`);
		process.exit(1);
	}
	// Dua RT menunjuk spreadsheet yang sama = keduanya berbagi data warga.
	if (iSheet !== -1 && body.some((r) => sama(r[iSheet], sheetBaru))) {
		console.error(
			`Spreadsheet ${sheetBaru} sudah dipakai RT lain di registry. Batal.`,
		);
		process.exit(1);
	}

	const tujuan = await periksaTujuan();
	console.log(`tujuan   : "${tujuan.judul}" (${sheetBaru})`);

	const struktur = await bacaStruktur();
	console.log(
		`struktur : ${struktur.map((s) => `${s.tab}(${s.header.length})`).join(", ")}`,
	);

	const sudahAda = new Set(tujuan.tabs.map((t) => t.title));
	const perluTambah = struktur.filter((s) => !sudahAda.has(s.tab));
	if (perluTambah.length > 0) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: sheetBaru,
			requestBody: {
				requests: perluTambah.map((s) => ({
					addSheet: { properties: { title: s.tab } },
				})),
			},
		});
		console.log(`tab dibuat: ${perluTambah.map((s) => s.tab).join(", ")}`);
	}

	await sheets.spreadsheets.values.batchUpdate({
		spreadsheetId: sheetBaru,
		requestBody: {
			valueInputOption: "RAW",
			data: struktur.map(({ tab, header: h }) => ({
				range: `${tab}!A1`,
				values: [h],
			})),
		},
	});
	console.log("header ditulis");

	// Buang tab default kosong ("Sheet1"/"Sheet 1") supaya spreadsheet bersih.
	const bawaan = tujuan.tabs.filter(
		(t) =>
			/^sheet ?1$/i.test(t.title) && !struktur.some((s) => s.tab === t.title),
	);
	if (bawaan.length > 0) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: sheetBaru,
			requestBody: {
				requests: bawaan.map((t) => ({ deleteSheet: { sheetId: t.id } })),
			},
		});
		console.log(`tab bawaan dihapus: ${bawaan.map((t) => t.title).join(", ")}`);
	}

	await sheets.spreadsheets.values.append({
		spreadsheetId: REGISTRY_ID,
		range: "rt",
		valueInputOption: "RAW",
		insertDataOption: "INSERT_ROWS",
		requestBody: {
			values: [
				[
					idRt,
					namaRt,
					rw,
					kelurahan,
					sheetBaru,
					"TRUE",
					new Date().toISOString(),
				],
			],
		},
	});
	console.log(`\nRT "${idRt}" (${namaRt}) terdaftar.`);
	console.log(
		"Langkah terakhir: buka /akun, set kolom RT untuk akun pengurus RT itu.",
	);
}

main().catch((e) => {
	console.error(`\n${e?.message ?? e}`);
	process.exit(1);
});
