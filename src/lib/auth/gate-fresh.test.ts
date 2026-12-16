import { describe, expect, it, vi } from "vitest";
import { perluLengkapiData, perluLengkapiDataUntuk } from "@/lib/auth/gate";

/**
 * Gerbang identitas: aturan murni + jalur pembacaan fresh.
 *
 * Bug 20 Sep: warga mengirim klaim, dapat 200, lalu dipantulkan balik ke
 * /lengkapi dan mentok di situ. Sebabnya cache 60 s hidup PER INSTANCE
 * serverless — PUT membatalkan cache di instance A, render layout mendarat di
 * instance B yang masih memegang snapshot lama, gerbang melihat id_rt kosong.
 *
 * Test di bawah mengunci dua hal: aturannya tidak berubah, dan gerbang benar-
 * benar MEMBACA ULANG (bukan memakai nilai yang sudah dipegang).
 */

describe("perluLengkapiData — aturan murni (tidak berubah)", () => {
	it("pending tanpa id_rt -> wajib lengkapi", () => {
		expect(perluLengkapiData({ status: "pending" })).toBe(true);
	});

	it("pending dengan id_rt + nama -> TIDAK wajib lengkapi", () => {
		expect(
			perluLengkapiData({ status: "pending", idRt: "01", namaKlaim: "Asep" }),
		).toBe(false);
	});

	it("nama berisi spasi saja -> masih wajib lengkapi", () => {
		expect(
			perluLengkapiData({ status: "pending", idRt: "01", namaKlaim: "   " }),
		).toBe(true);
	});

	it("aktif / ditolak / nonaktif tidak digerbang", () => {
		for (const status of ["aktif", "ditolak", "nonaktif"]) {
			expect(perluLengkapiData({ status, idRt: null })).toBe(false);
		}
	});

	it("rw tidak digerbang walau pending tanpa id_rt", () => {
		expect(
			perluLengkapiData({ status: "pending", idRt: null, role: "rw" }),
		).toBe(false);
	});

	it("baris kosong -> tidak digerbang", () => {
		expect(perluLengkapiData(null)).toBe(false);
		expect(perluLengkapiData(undefined)).toBe(false);
	});
});

describe("perluLengkapiDataUntuk — baca ulang, bukan pakai nilai lama", () => {
	it("memanggil pembaca SETIAP kali (tidak ada nilai yang dipegang)", async () => {
		const baca = vi.fn().mockResolvedValue({ status: "pending" });
		await perluLengkapiDataUntuk(baca);
		await perluLengkapiDataUntuk(baca);
		expect(baca).toHaveBeenCalledTimes(2);
	});

	it("snapshot lama (id_rt kosong) -> pantul ke /lengkapi", async () => {
		const bacaBasi = vi
			.fn()
			.mockResolvedValue({ status: "pending", idRt: "", namaKlaim: "" });
		expect(await perluLengkapiDataUntuk(bacaBasi)).toBe(true);
	});

	it("baris FRESH sesudah klaim tersimpan -> TIDAK pantul (inti bug 20 Sep)", async () => {
		// Inilah yang terjadi sesudah perbaikan: pembaca mengembalikan baris
		// terbaru, jadi warga yang sudah berhasil tidak dipantulkan lagi.
		const bacaFresh = vi
			.fn()
			.mockResolvedValue({ status: "pending", idRt: "01", namaKlaim: "Asep" });
		expect(await perluLengkapiDataUntuk(bacaFresh)).toBe(false);
	});

	it("perubahan di sisi Sheets langsung terlihat, tanpa tunggu TTL 60 s", async () => {
		// Pembaca yang sama, dua jawaban berbeda berurutan — meniru klaim yang
		// baru tersimpan di antara dua render.
		const baca = vi
			.fn()
			.mockResolvedValueOnce({ status: "pending", idRt: "" })
			.mockResolvedValueOnce({
				status: "pending",
				idRt: "01",
				namaKlaim: "Asep",
			});
		expect(await perluLengkapiDataUntuk(baca)).toBe(true);
		expect(await perluLengkapiDataUntuk(baca)).toBe(false);
	});
});
