/**
 * Migrasi data RT 02 dari spreadsheet management → data-warga-rt-2.
 *
 * Setelah migrasi:
 * - data-warga-rt-2 punya semua data keluarga + warga RT 02
 * - registry RT 02 nunjuk ke data-warga-rt-2
 * - management dibersihin: tab keluarga, warga, pengaduan, surat, nomor_surat dihapus
 * - management sisain cuma: users, pengaturan, rt (general stuff)
 *
 * Jalankan sekali: node scripts/migrasi-rt2.mjs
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

const MGMT_ID = env.SPREADSHEET_ID;
const RT2_ID = "1_eZvf4BdD5SiDbo4Zo0NtLNcQ3sbnCeJeznQvzVvc7Y";

const auth = new google.auth.JWT({
	email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(env.GOOGLE_PRIVATE_KEY_B64, "base64").toString("utf8"),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

async function main() {
	// ── 1. Baca semua data dari management ──────────────────────
	console.log("1. Membaca data dari management...");

	const kelRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "keluarga",
		valueRenderOption: "UNFORMATTED_VALUE",
	});
	const kelRows = (kelRes.data.values || []).slice(1); // buang header
	console.log(`   keluarga: ${kelRows.length} baris`);

	const wrgRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "warga",
		valueRenderOption: "UNFORMATTED_VALUE",
	});
	const wrgRows = (wrgRes.data.values || []).slice(1); // buang header
	console.log(`   warga: ${wrgRows.length} baris`);

	// Baca pengaduan, surat, nomor_surat (untuk salin header+data kalau ada)
	const pgRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "pengaduan",
		valueRenderOption: "UNFORMATTED_VALUE",
	});
	const pgRows = pgRes.data.values || [];
	console.log(`   pengaduan: ${pgRows.length} baris (incl header)`);

	const srRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "surat",
		valueRenderOption: "UNFORMATTED_VALUE",
	});
	const srRows = srRes.data.values || [];
	console.log(`   surat: ${srRows.length} baris (incl header)`);

	const nsRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "nomor_surat",
		valueRenderOption: "UNFORMATTED_VALUE",
	});
	const nsRows = nsRes.data.values || [];
	console.log(`   nomor_surat: ${nsRows.length} baris (incl header)`);

	// ── 2. Salin data ke data-warga-rt-2 ────────────────────────
	console.log("\n2. Menyalin data ke data-warga-rt-2...");

	// Keluarga: append semua baris
	if (kelRows.length > 0) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: RT2_ID,
			range: "keluarga!A1",
			valueInputOption: "RAW",
			insertDataOption: "INSERT_ROWS",
			requestBody: { values: kelRows },
		});
		console.log(`   ✓ keluarga: ${kelRows.length} baris disalin`);
	}

	// Warga: append semua baris
	if (wrgRows.length > 0) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: RT2_ID,
			range: "warga!A1",
			valueInputOption: "RAW",
			insertDataOption: "INSERT_ROWS",
			requestBody: { values: wrgRows },
		});
		console.log(`   ✓ warga: ${wrgRows.length} baris disalin`);
	}

	// Pengaduan: salin data (kalau ada baris selain header)
	if (pgRows.length > 1) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: RT2_ID,
			range: "pengaduan!A1",
			valueInputOption: "RAW",
			insertDataOption: "INSERT_ROWS",
			requestBody: { values: pgRows.slice(1) },
		});
		console.log(`   ✓ pengaduan: ${pgRows.length - 1} baris disalin`);
	} else {
		console.log("   ✓ pengaduan: tidak ada data untuk disalin");
	}

	// Surat
	if (srRows.length > 1) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: RT2_ID,
			range: "surat!A1",
			valueInputOption: "RAW",
			insertDataOption: "INSERT_ROWS",
			requestBody: { values: srRows.slice(1) },
		});
		console.log(`   ✓ surat: ${srRows.length - 1} baris disalin`);
	} else {
		console.log("   ✓ surat: tidak ada data untuk disalin");
	}

	// Nomor surat
	if (nsRows.length > 1) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: RT2_ID,
			range: "nomor_surat!A1",
			valueInputOption: "RAW",
			insertDataOption: "INSERT_ROWS",
			requestBody: { values: nsRows.slice(1) },
		});
		console.log(`   ✓ nomor_surat: ${nsRows.length - 1} baris disalin`);
	} else {
		console.log("   ✓ nomor_surat: tidak ada data untuk disalin");
	}

	// ── 3. Update registry: RT 02 → data-warga-rt-2 ─────────────
	console.log("\n3. Update registry: RT 02 → data-warga-rt-2...");

	// Baca registry
	const regRes = await sheets.spreadsheets.values.get({
		spreadsheetId: MGMT_ID,
		range: "rt",
	});
	const regRows = regRes.data.values || [];
	const header = regRows[0];
	const _iSheet = header.indexOf("spreadsheet_id");
	const iId = header.indexOf("id_rt");

	// Cari baris RT 02
	for (let i = 1; i < regRows.length; i++) {
		if (String(regRows[i][iId]).trim() === "02") {
			// Update cell spreadsheet_id
			await sheets.spreadsheets.values.update({
				spreadsheetId: MGMT_ID,
				range: `rt!E${i + 1}`, // kolom E = spreadsheet_id
				valueInputOption: "RAW",
				requestBody: { values: [[RT2_ID]] },
			});
			console.log(`   ✓ RT 02 spreadsheet_id updated ke ${RT2_ID}`);
			break;
		}
	}

	// ── 4. Bersihkan management: hapus tab data, sisain general ─
	console.log("\n4. Membersihkan management (hapus tab data)...");

	const mgmtMeta = await sheets.spreadsheets.get({ spreadsheetId: MGMT_ID });
	const tabsToDelete = mgmtMeta.data.sheets
		.filter((s) =>
			["keluarga", "warga", "pengaduan", "surat", "nomor_surat"].includes(
				s.properties.title,
			),
		)
		.map((s) => ({ title: s.properties.title, sheetId: s.properties.sheetId }));

	console.log(
		"   Tab yang akan dihapus:",
		tabsToDelete.map((t) => t.title).join(", "),
	);

	if (tabsToDelete.length > 0) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: MGMT_ID,
			requestBody: {
				requests: tabsToDelete.map((t) => ({
					deleteSheet: { sheetId: t.sheetId },
				})),
			},
		});
		console.log("   ✓ Tab data dihapus dari management");
	}

	// ── 5. Verifikasi ───────────────────────────────────────────
	console.log("\n5. Verifikasi...");

	const rt2Final = await sheets.spreadsheets.get({ spreadsheetId: RT2_ID });
	console.log("   data-warga-rt-2 tabs:");
	for (const s of rt2Final.data.sheets) {
		const res = await sheets.spreadsheets.values.get({
			spreadsheetId: RT2_ID,
			range: `${s.properties.title}!A1:A5`,
		});
		console.log(
			`     ${s.properties.title}: ${(res.data.values || []).length} rows`,
		);
	}

	const mgmtFinal = await sheets.spreadsheets.get({ spreadsheetId: MGMT_ID });
	console.log("   management tabs:");
	for (const s of mgmtFinal.data.sheets) {
		console.log(`     ${s.properties.title}`);
	}

	console.log("\n✅ Migrasi selesai!");
}

main().catch((e) => {
	console.error("Migrasi gagal:", e.message);
	process.exit(1);
});
