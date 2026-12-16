#!/usr/bin/env node
/**
 * MIGRASI: pecah kolom `rekening_tujuan` jadi `bank_tujuan` + `nomor_tujuan`
 * di tab `donasi` (25 Sep 2026).
 *
 * KENAPA
 * ------
 * Dulu tujuan transfer disimpan sebagai SATU kolom berisi "Mandiri 10249081209".
 * Warga mengetik ulang nomor itu di aplikasi bank, dan nomornya tercampur nama
 * bank — salah baca jadi gampang, dan tombol salin tidak bisa menyalin angkanya
 * saja. Sekarang dipisah di sumbernya (form pengurus), jadi modal warga tinggal
 * menampilkan.
 *
 * ⚠️  SKRIP INI MENULIS KE GOOGLE SHEETS. JANGAN DIJALANKAN OTOMATIS.
 *     Aturan repo: skrip yang menulis ke sheet produksi hanya ditulis, tidak
 *     dijalankan oleh agent. Jalankan sendiri, sadar, satu kali.
 *
 * CARA PAKAI
 * ----------
 *   # 1. Lihat dulu apa yang AKAN berubah (tidak menulis apa pun):
 *   node scripts/migrasi-rekening-donasi.mjs
 *
 *   # 2. Baru tulis sungguhan:
 *   node scripts/migrasi-rekening-donasi.mjs --apply
 *
 *   # 3. Kalau salah, kembalikan (pakai cadangan yang dibuat langkah 2):
 *   node scripts/migrasi-rekening-donasi.mjs --pulihkan .cadangan-rekening-<stamp>.json
 *
 * AMAN DIULANG
 * ------------
 * Baris yang `bank_tujuan`+`nomor_tujuan`-nya sudah terisi DILEWATI, jadi
 * menjalankan dua kali tidak merusak apa pun. Kalau `rekening_tujuan` sudah
 * tidak ada di header, skrip berhenti dengan pesan jelas — bukan menebak.
 */

import { readFile, writeFile } from "node:fs/promises";
import { createSign } from "node:crypto";

// ── ID sheet dibaca dari env, TIDAK di-hardcode: skrip ini bisa diarahkan ke
//    staging untuk diuji dulu. Jangan pernah mengarahkannya ke produksi tanpa
//    sadar — lihat pagar di bawah.
const ID_SHEET = process.env.SPREADSHEET_ID ?? "";
const TAB = "donasi";

/**
 * Sheet PRODUKSI. `.env` repo ini menunjuk ke sini (keputusan lama yang tak
 * pernah diubah), jadi `node scripts/migrasi-...mjs` POLOS akan memakan data
 * produksi — tanpa perlu salah ketik apa pun. Itu satu-satunya cara yang
 * mungkin, karena itu pagarnya di sini.
 *
 * Untuk sungguhan ke produksi, harus disengaja: MIGRASI_KE_PRODUKSI=ya
 * (dan sebaiknya setelah dry-run + cadangan diperiksa).
 */
const ID_PRODUKSI = "166ZSh1_62RKlILNOCAcRY2T4vw_tMXyENSDDE61tr5c";
const IZINKAN_PRODUKSI = process.env.MIGRASI_KE_PRODUKSI === "ya";

/**
 * Sheet STAGING — sasaran uji. Dicatat sebagai konstanta, sama seperti skrip
 * lain di scripts/ (mis. init-dokumen-tab.mjs), supaya tidak perlu mencari
 * ulang tiap kali dan tidak salah salin.
 */
const ID_STAGING = "1H8-hliiqqOutRbylE9hMaD1MpTKhMSERpyZH8rNVxnc";

const SHEET_API = "https://sheets.googleapis.com/v4/spreadsheets";

/** Kolom yang jadi urusan skrip ini. */
const KOL_LAMA = "rekening_tujuan";
const KOL_BANK = "bank_tujuan";
const KOL_NOMOR = "nomor_tujuan";

const ARG = new Set(process.argv.slice(2));
const APPLY = ARG.has("--apply");
const IDX_PULIHKAN = process.argv.indexOf("--pulihkan");
const BERKAS_PULIHKAN = IDX_PULIHKAN >= 0 ? process.argv[IDX_PULIHKAN + 1] : null;

// ── Kredensial ────────────────────────────────────────────────────────────────
// Kunci service account dibaca dari env yang sudah dipakai repo ini
// (GOOGLE_PRIVATE_KEY_B64 + GOOGLE_SERVICE_ACCOUNT_EMAIL). TIDAK PERNAH dicetak.
function ambilKredensial() {
	const email =
		process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ??
		process.env.GOOGLE_SA_EMAIL ??
		"";
	const b64 = process.env.GOOGLE_PRIVATE_KEY_B64 ?? "";
	if (!email || !b64) {
		throw new Error(
			"GOOGLE_SERVICE_ACCOUNT_EMAIL dan GOOGLE_PRIVATE_KEY_B64 harus ada di env.\n" +
				"Jangan tempel kuncinya di sini — ekspor dulu dari .env repo.",
		);
	}
	const key = Buffer.from(b64, "base64").toString("utf8");
	return { email, key };
}

let _token = null;
async function token() {
	if (_token && _token.kedaluwarsa > Date.now() + 60_000) return _token.nilai;
	const { email, key } = ambilKredensial();
	const now = Math.floor(Date.now() / 1000);
	const klaim = {
		iss: email,
		scope: "https://www.googleapis.com/auth/spreadsheets",
		aud: "https://oauth2.googleapis.com/token",
		exp: now + 3600,
		iat: now,
	};
	const b64url = (o) =>
		Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString(
			"base64url",
		);
	const inti = `${b64url({ alg: "RS256", typ: "JWT" })}.${b64url(klaim)}`;
	const sig = createSign("RSA-SHA256").update(inti).sign(key).toString("base64url");
	const jwt = `${inti}.${sig}`;

	const res = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: jwt,
		}),
	});
	if (!res.ok) throw new Error(`Gagal ambil token: HTTP ${res.status}`);
	const j = await res.json();
	_token = { nilai: j.access_token, kedaluwarsa: Date.now() + 3000_000 };
	return _token.nilai;
}

async function sheets(path, init = {}) {
	const t = await token();
	const res = await fetch(`${SHEET_API}/${ID_SHEET}${path}`, {
		...init,
		headers: {
			Authorization: `Bearer ${t}`,
			"Content-Type": "application/json",
			...(init.headers ?? {}),
		},
	});
	if (!res.ok) {
		const teks = await res.text();
		throw new Error(`Sheets ${path} → HTTP ${res.status}: ${teks.slice(0, 300)}`);
	}
	return res.json();
}

async function bacaSemua() {
	const r = await sheets(
		`/values/${encodeURIComponent(`${TAB}!A1:AZ`)}?majorDimension=ROWS`,
	);
	return r.values ?? [];
}

async function tulisSel(rentang, nilai) {
	await sheets(
		`/values/${encodeURIComponent(`${TAB}!${rentang}`)}?valueInputOption=RAW`,
		{ method: "PUT", body: JSON.stringify({ values: nilai }) },
	);
}

/**
 * Tambah satu kolom header di KANAN, kembalikan indeksnya (0-based).
 *
 * Kenapa perlu: `bank_tujuan`/`nomor_tujuan` belum ada di header sheet RT.
 * Tanpa ini, `header.indexOf("bank_tujuan")` = -1, dan `huruf(-1)` jadi "@" —
 * nilai ditulis ke kolom yang tidak ada. Header-nya juga tidak pernah dibuat,
 * jadi UI tetap tidak menemukan kolomnya dan pesan "belum mencantumkan tujuan
 * transfer" terus muncul walau migrasi "sukses".
 *
 * Memakai APPEND ke baris 1 (VALUES mode), bukan batchUpdate/insertDimension:
 * insertDimension menggeser kolom dan membuat rumus/lebar kolom ikut geser,
 * sedangkan kita cuma perlu satu nama di sebelah kanan data yang sudah ada.
 * Append menaruh tepat setelah sel terakhir yang terisi di baris header.
 */
async function tambahKolom(nama) {
	const r = await sheets(
		`/values/${encodeURIComponent(`${TAB}!1:1`)}:append` +
			"?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
		{ method: "POST", body: JSON.stringify({ values: [[nama]] }) },
	);
	// `updatedRange` berbentuk "donasi!M1" → ambil abjad kolomnya.
	const abjad = /!([A-Z]+)/.exec(r.updates?.updatedRange ?? "")?.[1];
	const idx = abjad ? abjadKeIndeks(abjad) : -1;
	if (idx < 0) {
		throw new Error(
			`Gagal menambah kolom "${nama}": Sheets tidak melaporkan posisinya ` +
				`(updatedRange=${JSON.stringify(r.updates?.updatedRange)}). ` +
				"Berhenti supaya tidak menulis ke kolom yang salah.",
		);
	}
	return idx;
}

/** "M" → 12, "AA" → 26. */
function abjadKeIndeks(s) {
	let n = 0;
	for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64);
	return n - 1;
}

/**
 * Pecah "Mandiri 10249081209" → { bank: "Mandiri", nomor: "10249081209" }.
 *
 * SENGAJA konservatif: kalau tidak yakin, JANGAN tebak. Baris yang tidak bisa
 * dipecah dengan yakin akan DILAPORKAN untuk diisi manual oleh pengurus —
 * lebih baik pengurus mengetik sekali daripada skrip menaruh nomor salah yang
 * dipakai warga untuk transfer.
 */
function pecah(teks) {
	const s = (teks ?? "").trim();
	if (!s) return { bank: "", nomor: "", yakin: true };

	// Pola: "<nama bank> <nomor>", nama bank tanpa digit, nomor berdigit >= 6.
	const m = s.match(/^([^\d]+?)\s+([\d][\d\s-]{5,})$/);
	if (m) {
		const nomor = m[2].replace(/\s+/g, "").trim();
		if (nomor.length >= 6) {
			return { bank: m[1].trim(), nomor, yakin: true };
		}
	}

	// "10249081209" saja — nomor tanpa bank. Bank dibiarkan kosong supaya
	// pengurus mengisinya; lebih baik kosong daripada salah nama bank.
	if (/^[\d][\d\s-]{5,}$/.test(s)) {
		return { bank: "", nomor: s.replace(/\s+/g, ""), yakin: false };
	}

	// Tidak cocok pola apa pun (mis. "QRIS RT 01", atau "a/n Kas RT" panjang).
	return { bank: s, nomor: "", yakin: false };
}

function stamp() {
	const d = new Date();
	const p = (n) => String(n).padStart(2, "0");
	return (
		`${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-` +
		`${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
	);
}

// ── Mode pulihkan ────────────────────────────────────────────────────────────
if (BERKAS_PULIHKAN) {
	const isi = JSON.parse(await readFile(BERKAS_PULIHKAN, "utf8"));
	console.log(`Memulihkan ${isi.baris.length} baris dari ${BERKAS_PULIHKAN}…`);
	for (const b of isi.baris) {
		// Tulis balik ke kolom LAMA, kosongkan yang baru.
		await tulisSel(`${b.kolomLama}${b.nomorBaris}`, [[b.nilaiLama]]);
		await tulisSel(`${b.kolomBank}${b.nomorBaris}`, [[""]]);
		await tulisSel(`${b.kolomNomor}${b.nomorBaris}`, [[""]]);
	}
	console.log("Selesai. Periksa sheet-nya.");
	process.exit(0);
}

// ── Jalur utama ──────────────────────────────────────────────────────────────
if (!ID_SHEET) {
	console.error(
		"SPREADSHEET_ID belum diisi.\n" +
			"Uji ke staging dulu:\n" +
			`  SPREADSHEET_ID=${ID_STAGING} node scripts/migrasi-rekening-donasi.mjs`,
	);
	process.exit(1);
}

// Pagar produksi. Tanpa ini, `.env` yang menunjuk produksi membuat perintah
// paling wajar (`node scripts/migrasi-...mjs`) langsung menulis ke data
// sungguhan — dan tiap kali, karena ARG ada di memori, bukan di berkas.
// Diperiksa SEBELUM baca/tulis apa pun.
if (ID_SHEET === ID_PRODUKSI && !IZINKAN_PRODUKSI) {
	console.error(
		[
			"BERHENTI — ID_SHEET menunjuk sheet PRODUKSI.",
			"",
			"Ini hampir pasti bukan yang kamu mau: .env repo ini memang menunjuk",
			"produksi, jadi perintah polos pun kena. Uji ke staging dulu:",
			"",
			`  SPREADSHEET_ID=${ID_STAGING} node scripts/migrasi-rekening-donasi.mjs`,
			"",
			"Kalau memang sengaja ke produksi (setelah dry-run staging + cadangan",
			"diperiksa + ACC), ulangi dengan: MIGRASI_KE_PRODUKSI=ya",
		].join("\n"),
	);
	process.exit(1);
}

const rows = await bacaSemua();
if (rows.length === 0) {
	console.error(`Tab "${TAB}" kosong atau tidak ada. Berhenti.`);
	process.exit(1);
}

const header = rows[0];
const iLama = header.indexOf(KOL_LAMA);
let iBank = header.indexOf(KOL_BANK);
let iNomor = header.indexOf(KOL_NOMOR);

if (iLama < 0 && iBank >= 0 && iNomor >= 0) {
	console.log(
		`Header sudah punya "${KOL_BANK}" dan "${KOL_NOMOR}", tanpa "${KOL_LAMA}".\n` +
			"Sepertinya migrasi sudah pernah dijalankan. Tidak ada yang dikerjakan.",
	);
	process.exit(0);
}
if (iLama < 0) {
	console.error(
		`Kolom "${KOL_LAMA}" tidak ada di header, dan "${KOL_BANK}"/"${KOL_NOMOR}" ` +
			"juga belum lengkap. Berhenti — jangan menebak struktur sheet.",
	);
	process.exit(1);
}

// Kolom baru dibuat HANYA saat APPLY — dry-run tidak boleh mengubah apa pun.
// Diperiksa di sini (bukan nanti) supaya nomor kolom di bawah sudah benar dan
// tidak ada `huruf(-1)` = "@" yang menulis ke kolom tidak ada.
const huruf = (i) => String.fromCharCode(65 + i); // A..Z cukup (iLama < 26)

if (iBank < 0 || iNomor < 0) {
	if (!APPLY) {
		console.log(
			`Kolom "${KOL_BANK}" dan/atau "${KOL_NOMOR}" belum ada di header.\n` +
				"Dry-run: tidak dibuat sekarang. Saat --apply, keduanya ditambahkan\n" +
				"di kanan kolom terakhir (kolom lama tidak digeser, tidak dihapus).",
		);
		console.log();
	} else {
		if (iBank < 0) iBank = await tambahKolom(KOL_BANK);
		if (iNomor < 0) iNomor = await tambahKolom(KOL_NOMOR);
		console.log(
			`Kolom header ditambahkan: "${KOL_BANK}"=${huruf(iBank)}, ` +
				`"${KOL_NOMOR}"=${huruf(iNomor)}`,
		);
		console.log();
	}
}

const RENCANA = [];
const PERLU_MANUAL = [];

for (let r = 1; r < rows.length; r++) {
	const baris = rows[r];
	const lama = (baris[iLama] ?? "").trim();
	const sudahBank = (baris[iBank] ?? "").trim();
	const sudahNomor = (baris[iNomor] ?? "").trim();
	const no = r + 1; // nomor baris di sheet (1-indexed, +1 untuk header)

	if (sudahBank || sudahNomor) continue; // sudah dipindah — aman diulang
	if (!lama) continue; // memang kosong

	const { bank, nomor, yakin } = pecah(lama);
	const id = (baris[0] ?? "").trim() || `(baris ${no})`;
	RENCANA.push({ no, id, lama, bank, nomor, yakin });
	if (!yakin) PERLU_MANUAL.push({ no, id, lama, bank, nomor });
}

console.log(`Tab         : ${TAB}`);
console.log(`Total baris : ${rows.length - 1} (tanpa header)`);
console.log(`Akan diubah : ${RENCANA.length}`);
console.log(`Perlu manual: ${PERLU_MANUAL.length}`);
console.log();

for (const p of RENCANA) {
	const tanda = p.yakin ? "  " : "⚠️";
	console.log(
		`${tanda} baris ${p.no}  ${JSON.stringify(p.lama)}` +
			`  →  bank=${JSON.stringify(p.bank)} nomor=${JSON.stringify(p.nomor)}` +
			`   [${p.id.slice(0, 12)}]`,
	);
}

if (PERLU_MANUAL.length > 0) {
	console.log();
	console.log(
		`⚠️  ${PERLU_MANUAL.length} baris TIDAK dipecah otomatis — isi sendiri lewat ` +
			"form donasi di aplikasi (kolom bank dan/atau nomor):",
	);
	for (const p of PERLU_MANUAL) {
		console.log(`   baris ${p.no}: ${JSON.stringify(p.lama)}`);
	}
}

if (!APPLY) {
	console.log();
	console.log("Ini DRY-RUN. Tidak ada yang ditulis.");
	console.log("Untuk menulis sungguhan, ulangi dengan --apply");
	process.exit(0);
}

// Cadangan sebelum menulis apa pun.
const cadangan = {
	stamp: stamp(),
	idSheet: ID_SHEET,
	tab: TAB,
	header,
	kolomLama: huruf(iLama),
	kolomBank: huruf(iBank),
	kolomNomor: huruf(iNomor),
	baris: RENCANA.map((p) => ({
		nomorBaris: p.no,
		kolomLama: huruf(iLama),
		kolomBank: huruf(iBank),
		kolomNomor: huruf(iNomor),
		nilaiLama: p.lama,
		nilaiBankBaru: p.bank,
		nilaiNomorBaru: p.nomor,
	})),
};
const berkasCadangan = `./.cadangan-rekening-${cadangan.stamp}.json`;
await writeFile(berkasCadangan, JSON.stringify(cadangan, null, 2), "utf8");
console.log();
console.log(`Cadangan ditulis: ${berkasCadangan}`);

let berhasil = 0;
for (const p of RENCANA) {
	// Hanya baris yang YAKIN yang ditulis otomatis. Yang ragu dibiarkan,
	// supaya pengurus yang memutuskan — bukan skrip.
	if (!p.yakin) continue;
	await tulisSel(`${cadangan.kolomBank}${p.no}`, [[p.bank]]);
	await tulisSel(`${cadangan.kolomNomor}${p.no}`, [[p.nomor]]);
	berhasil++;
	console.log(`  ✓ baris ${p.no} dipindah`);
}

console.log();
console.log(`Selesai. ${berhasil} baris dipindah.`);
if (PERLU_MANUAL.length > 0) {
	console.log(
		`${PERLU_MANUAL.length} baris menunggu isian manual — lihat daftar di atas.`,
	);
}
console.log();
console.log(
	"Kolom lama SENGAJA dibiarkan (tidak dihapus) supaya masih ada jejak\n" +
		"kalau ada yang perlu dicek. Ganti nama header lama jadi\n" +
		`"${KOL_LAMA}_lama" kalau sudah yakin, supaya kode tidak membacanya lagi.`,
);
