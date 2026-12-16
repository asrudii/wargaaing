import { beforeEach, describe, expect, it, vi } from "vitest";

const listDonasi = vi.fn();
const buatDonasi = vi.fn();
const ubahStatusDonasi = vi.fn();
const listKontribusi = vi.fn();
vi.mock("@/lib/tenant/registry", () => ({
	runWithRegistry: (fn: () => unknown) => fn(),
}));
vi.mock("./donasi", () => ({ listDonasi }));
vi.mock("./donasi-tulis", () => ({
	buatDonasi,
	ubahStatusDonasi,
	listKontribusi,
}));

const { daftarDonasiRw, buatDonasiRw, penandaRw } = await import("./donasi-rw");

beforeEach(() => vi.clearAllMocks());

describe("penandaRw", () => {
	it("kunci pemilik = rw:<kode>", () => {
		expect(penandaRw("01")).toBe("rw:01");
	});
});

describe("daftarDonasiRw", () => {
	it("baca tab global dengan kunci rw:<kode>", async () => {
		listDonasi.mockResolvedValue([{ id: "D-1" }]);
		expect(await daftarDonasiRw("01")).toEqual([{ id: "D-1" }]);
		expect(listDonasi).toHaveBeenCalledWith("rw:01");
	});

	it("kode kosong -> kosong, tak menyentuh sheet", async () => {
		expect(await daftarDonasiRw("")).toEqual([]);
		expect(listDonasi).not.toHaveBeenCalled();
	});
});

describe("buatDonasiRw", () => {
	it("tulis ke tab global sebagai pemilik rw:<kode>", async () => {
		buatDonasi.mockResolvedValue({ id: "D-9" });
		await buatDonasiRw(
			{
				judul: "Kerja bakti",
				target: 1000000,
				bank_tujuan: "Mandiri",
				nomor_tujuan: "123",
			},
			"Udi",
			"01",
		);
		expect(buatDonasi).toHaveBeenCalledWith(
			{
				judul: "Kerja bakti",
				target: 1000000,
				bank_tujuan: "Mandiri",
				nomor_tujuan: "123",
			},
			"rw:01",
			"Udi",
		);
	});

	it("kode kosong -> ditolak", async () => {
		await expect(
			buatDonasiRw(
				{ judul: "x", target: 1, bank_tujuan: "M", nomor_tujuan: "1" },
				"Udi",
				"",
			),
		).rejects.toThrow(/RW_TAK_TERDEFINISI/);
	});
});
