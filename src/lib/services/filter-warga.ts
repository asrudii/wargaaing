import type { Row } from "@/lib/sheets/repo";
import { umur } from "@/lib/utils";

export function kelompokUsia(usia: number) {
	return usia <= 5
		? "balita"
		: usia <= 17
			? "anak"
			: usia <= 59
				? "dewasa"
				: "lansia";
}

export function filterWarga(
	rows: Row[],
	params: URLSearchParams,
	now = new Date(),
): Row[] {
	const q = params.get("q")?.trim().toLowerCase();
	const status = params.get("status")?.trim();
	const usia = params.get("umur")?.trim();
	if (!q && !status && !usia) return rows;
	return rows.filter((row) => {
		if (status && row.status_verifikasi !== status) return false;
		if (
			q &&
			![row.nama_lengkap, row.nik, row.no_kk, row.tempat_lahir].some((v) =>
				v?.toLowerCase().includes(q),
			)
		)
			return false;
		if (!usia) return true;
		const tahun = umur(row.tanggal_lahir, now);
		return tahun !== null && kelompokUsia(tahun) === usia;
	});
}
