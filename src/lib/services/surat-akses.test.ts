import { describe, expect, it, vi } from "vitest";
import { STATUS_SURAT } from "@/lib/schemas/surat";
import {
	cekSurat,
	getSuratUntukCetak,
	listSurat,
	listSuratMilik,
} from "@/lib/services/surat";

const pemilik = "warga@example.test";
const surat = {
	nomor_tiket: "ABC",
	email_pemohon: pemilik,
	status_surat: STATUS_SURAT.DISETUJUI,
	dibuat_pada: "2026-01-01",
	nik: "privat",
	no_hp: "privat",
};
const rows = [
	surat,
	{
		...surat,
		nomor_tiket: "DEF",
		dibuat_pada: "2026-01-03",
		status_surat: STATUS_SURAT.MENUNGGU,
	},
	{
		...surat,
		nomor_tiket: "GHI",
		dibuat_pada: "2026-01-02",
		email_pemohon: "lain@example.test",
	},
	{ ...surat, nomor_tiket: "JKL", email_pemohon: "" },
];
vi.mock("@/lib/sheets/repo", () => ({ getAll: async () => rows }));

describe("Akses surat", () => {
	it("normalisasi tiket berlaku untuk status dan cetak", async () => {
		const status = await cekSurat(" abc ");
		expect(status?.nomor_tiket).toBe("ABC");
		expect(status).not.toHaveProperty("nik");
		expect(status).not.toHaveProperty("no_hp");
		expect(await getSuratUntukCetak(" abc ", pemilik.toUpperCase())).toEqual(
			surat,
		);
	});
	it("menolak cetak oleh akun lain atau tanpa pemilik", async () => {
		expect(await getSuratUntukCetak("GHI", pemilik)).toBeNull();
		expect(await getSuratUntukCetak("JKL", "")).toBeNull();
		expect(await listSuratMilik("")).toEqual([]);
	});
	it("pemilik belum bisa mencetak surat yang menunggu persetujuan", async () => {
		expect(await getSuratUntukCetak("DEF", pemilik)).toBeNull();
	});
	it("mengurutkan surat tanpa mengubah urutan sumber", async () => {
		const awal = [...rows];
		const semua = await listSurat();
		expect(semua[0].nomor_tiket).toBe("DEF");
		expect(rows).toEqual(awal);
		expect((await listSuratMilik(pemilik)).map((r) => r.nomor_tiket)).toEqual([
			"DEF",
			"ABC",
		]);
	});
});
