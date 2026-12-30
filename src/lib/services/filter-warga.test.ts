import { expect, it } from "vitest";
import { filterWarga, kelompokUsia } from "./filter-warga";

it.each([
	[5, "balita"],
	[6, "anak"],
	[17, "anak"],
	[18, "dewasa"],
	[59, "dewasa"],
	[60, "lansia"],
] as const)("usia %i masuk %s", (tahun, kelompok) => {
	expect(kelompokUsia(tahun)).toBe(kelompok);
});

const now = new Date(2026, 6, 1);
const warga = {
	nama_lengkap: "Bima",
	tempat_lahir: "Bandung",
	nik: "123",
	no_kk: "456",
	status_verifikasi: "AKTIF",
	tanggal_lahir: "2000-01-01",
};
it.each(["BIMA", " bandung ", "123", "456"])(
	"menggabungkan pencarian %s, status, dan umur",
	(q) => {
		const rows = [
			warga,
			{ ...warga, status_verifikasi: "LAIN" },
			{ ...warga, tanggal_lahir: "2024-01-01" },
			{ ...warga, tanggal_lahir: "" },
		];
		const params = new URLSearchParams({ q, status: "AKTIF", umur: "dewasa" });
		expect(filterWarga(rows, params, now)).toEqual([warga]);
	},
);
it("tanpa filter memakai daftar asal", () => {
	const rows = [warga];
	expect(filterWarga(rows, new URLSearchParams())).toBe(rows);
});
