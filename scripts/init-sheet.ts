import { envSpreadsheetId, sheetsClient } from "@/lib/sheets/client";

/**
 * One-shot bootstrap: create the three tabs (keluarga, warga, users) with
 * their header rows if missing. Run via `npm run init-sheet` after the
 * service account is configured and the sheet is shared with it.
 * Idempotent — existing tabs are left untouched.
 */

const TABS: Record<string, string[]> = {
	keluarga: [
		"id_keluarga",
		"no_kk",
		"nama_kepala_keluarga",
		"nik_kepala_keluarga",
		"alamat",
		"blok_gang",
		"rt",
		"rw",
		"kelurahan_desa",
		"kecamatan",
		"kabupaten_kota",
		"provinsi",
		"status_kepemilikan_rumah",
		"no_telepon_kk",
		"email_kk",
		"jumlah_anggota",
		"status_verifikasi",
		"dibuat_oleh",
		"dibuat_pada",
		"diperbarui_oleh",
		"diperbarui_pada",
		"diverifikasi_oleh",
		"diverifikasi_pada",
		"consent_pdp",
		"consent_pada",
		"is_aktif",
	],
	warga: [
		"id_warga",
		"id_keluarga",
		"no_kk",
		"nik",
		"nama_lengkap",
		"jenis_kelamin",
		"tempat_lahir",
		"tanggal_lahir",
		"agama",
		"pendidikan_terakhir",
		"jenis_pekerjaan",
		"golongan_darah",
		"status_perkawinan",
		"status_hubungan_dalam_keluarga",
		"kewarganegaraan",
		"no_paspor",
		"no_kitas_kitap",
		"nama_ayah",
		"nama_ibu",
		"no_telepon",
		"status_tinggal",
		"tanggal_status_tinggal",
		"keterangan_status",
		"status_verifikasi",
		"dibuat_oleh",
		"dibuat_pada",
		"diperbarui_oleh",
		"diperbarui_pada",
		"is_aktif",
	],
	users: [
		"email",
		"nama",
		"username",
		"role",
		"id_keluarga_terkait",
		"is_aktif",
		"status",
		"no_kk_klaim",
		"nik_klaim",
		"nama_klaim",
		"no_hp",
		"kata_sandi_hash",
		"diperbarui_oleh",
		"dibuat_pada",
		"diperbarui_pada",
		"id_rt",
	],
};

async function main() {
	const sheets = sheetsClient();
	const id = envSpreadsheetId();

	const meta = await sheets.spreadsheets.get({ spreadsheetId: id });
	const existing = new Set(
		(meta.data.sheets ?? []).map((s) => s.properties?.title),
	);

	for (const [tab, headers] of Object.entries(TABS)) {
		if (existing.has(tab)) {
			console.log(`✓ tab "${tab}" sudah ada — dilewati`);
			continue;
		}
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: id,
			requestBody: {
				requests: [{ addSheet: { properties: { title: tab } } }],
			},
		});
		await sheets.spreadsheets.values.update({
			spreadsheetId: id,
			range: `${tab}!A1`,
			valueInputOption: "RAW",
			requestBody: { values: [headers] },
		});
		console.log(`✓ tab "${tab}" dibuat + ${headers.length} kolom header`);
	}
	console.log("Selesai. Sheet siap dipakai.");
}

main().catch((e) => {
	console.error("init-sheet gagal:", e.message);
	process.exit(1);
});
