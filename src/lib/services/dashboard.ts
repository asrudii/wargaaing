import { kelompokUsia } from "@/lib/services/filter-warga";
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
	let totalKk = 0;
	let menungguVerifikasi = 0;
	let belumDiperbarui = 0;
	const batas = now.getTime() - YEAR_MS;
	for (const k of keluarga) {
		if (k.status_verifikasi === STATUS.MENUNGGU) menungguVerifikasi++;
		if (k.status_verifikasi !== STATUS.TERVERIFIKASI) continue;
		totalKk++;
		if (Date.parse(k.diperbarui_pada) < batas) belumDiperbarui++;
	}

	let totalWarga = 0;
	const usia = { balita: 0, anak: 0, dewasa: 0, lansia: 0 };
	let lakiLaki = 0;
	let perempuan = 0;
	for (const w of warga) {
		if (w.status_verifikasi !== STATUS.TERVERIFIKASI) continue;
		totalWarga++;
		if (w.jenis_kelamin === "Laki-laki") lakiLaki++;
		else if (w.jenis_kelamin === "Perempuan") perempuan++;
		const a = umur(w.tanggal_lahir, now);
		if (a !== null) usia[kelompokUsia(a)]++;
	}

	return {
		totalKk,
		totalWarga,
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
