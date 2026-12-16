import { listKeluarga, listWarga } from "@/lib/services/keluarga";
import { STATUS } from "@/lib/services/status";
import type { Row } from "@/lib/sheets/repo";
import { umur } from "@/lib/utils";

export { umur };

/** Dashboard tiles (§7.6). Computed from the cached snapshots — 0 extra reads. */
export type Ringkasan = {
	totalKk: number;
	totalWarga: number;
	lakiLaki: number;
	perempuan: number;
	usia: { balita: number; anak: number; dewasa: number; lansia: number };
	menungguVerifikasi: number;
	belumDiperbarui: number;
};

/** Age in whole years — re-exported from utils (client-safe). */

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Hitung ringkasan dari snapshot mentah. Fungsi murni — I/O ada di
 * `ringkasan()`, supaya aturan "hanya data terverifikasi yang dihitung" bisa
 * diuji tanpa menyentuh Sheets.
 *
 * Hanya baris TERVERIFIKASI yang masuk angka register. Baris yang masih
 * MENUNGGU VERIFIKASI atau PERLU PERBAIKAN dulu ikut terhitung, sehingga KK
 * yang belum sah sudah menambah "Total Kartu Keluarga" (laporan 12 Sep).
 * Antreannya tetap terlihat lewat tile "Menunggu Verifikasi" dan tab
 * "Perlu Ditindak" di halaman KK.
 */
export function susunRingkasan(
	keluarga: Row[],
	warga: Row[],
	now: Date = new Date(),
): Ringkasan {
	const keluargaTerverifikasi = keluarga.filter(
		(k) => k.status_verifikasi === STATUS.TERVERIFIKASI,
	);
	const wargaTerverifikasi = warga.filter(
		(w) => w.status_verifikasi === STATUS.TERVERIFIKASI,
	);

	const usia = { balita: 0, anak: 0, dewasa: 0, lansia: 0 };
	let lakiLaki = 0;
	let perempuan = 0;
	for (const w of wargaTerverifikasi) {
		if (w.jenis_kelamin === "Laki-laki") lakiLaki++;
		else if (w.jenis_kelamin === "Perempuan") perempuan++;

		const a = umur(w.tanggal_lahir, now);
		if (a === null) continue;
		if (a <= 5) usia.balita++;
		else if (a <= 17) usia.anak++;
		else if (a <= 59) usia.dewasa++;
		else usia.lansia++;
	}

	const menungguVerifikasi = keluarga.filter(
		(k) => k.status_verifikasi === STATUS.MENUNGGU,
	).length;

	// KK not touched in 12 months (§7.5) — mild, persistent pressure. Hanya
	// dari register terverifikasi: KK yang baru masuk belum "telat diperbarui".
	const belumDiperbarui = keluargaTerverifikasi.filter((k) => {
		const t = new Date(k.diperbarui_pada);
		return !Number.isNaN(t.getTime()) && now.getTime() - t.getTime() > YEAR_MS;
	}).length;

	return {
		totalKk: keluargaTerverifikasi.length,
		totalWarga: wargaTerverifikasi.length,
		lakiLaki,
		perempuan,
		usia,
		menungguVerifikasi,
		belumDiperbarui,
	};
}

/** Dashboard tiles dari snapshot yang sudah di-cache — 0 pembacaan tambahan. */
export async function ringkasan(): Promise<Ringkasan> {
	const [keluarga, warga] = await Promise.all([listKeluarga(), listWarga()]);
	return susunRingkasan(keluarga, warga);
}
