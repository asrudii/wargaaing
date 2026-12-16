import { describe, expect, it } from "vitest";
import { perluLengkapiData } from "@/lib/auth/gate";

/**
 * Pin gerbang "RT + nama wajib sebelum dashboard" (instruksi Udi 13 Sep 2026).
 *
 * Yang dijaga — dua arah kegagalan yang keduanya nyata:
 *  1. GERBANG BOCOR: akun pending tanpa RT atau tanpa nama lolos ke dashboard.
 *     Ketua RT lalu melihat pendaftar tanpa bahan dan dashboard penuh berisi
 *     data yang bukan milik siapa pun.
 *  2. GERBANG TERLALU KETAT: akun yang sudah berhak dikunci di form. Dua kasus
 *     nyata di data: warga lama yang `id_rt`-nya diisi pengurus langsung (tanpa
 *     lewat form klaim) dan superadmin yang memang tak punya `id_rt`.
 */
describe("perluLengkapiData", () => {
	it("pending tanpa RT maupun nama → perlu diisi", () => {
		expect(perluLengkapiData({ status: "pending" })).toBe(true);
		expect(
			perluLengkapiData({ status: "pending", idRt: null, namaKlaim: "" }),
		).toBe(true);
	});

	it("pending HANYA punya RT, nama kosong → perlu diisi", () => {
		expect(perluLengkapiData({ status: "pending", idRt: "01" })).toBe(true);
		expect(
			perluLengkapiData({ status: "pending", idRt: "01", namaKlaim: "   " }),
		).toBe(true);
	});

	it("pending HANYA punya nama, RT kosong → perlu diisi", () => {
		expect(perluLengkapiData({ status: "pending", namaKlaim: "Asep" })).toBe(
			true,
		);
	});

	it("pending dengan RT DAN nama → boleh lanjut", () => {
		expect(
			perluLengkapiData({
				status: "pending",
				idRt: "01",
				namaKlaim: "Asep Rudi",
			}),
		).toBe(false);
	});

	it("AKTIF tanpa id_rt tetap boleh lanjut (superadmin, warga lama)", () => {
		expect(perluLengkapiData({ status: "aktif", idRt: null })).toBe(false);
		expect(perluLengkapiData({ status: "aktif" })).toBe(false);
	});

	it("ditolak/nonaktif TIDAK digerbang — mereka perlu melihat alasannya", () => {
		expect(perluLengkapiData({ status: "ditolak", idRt: null })).toBe(false);
		expect(perluLengkapiData({ status: "nonaktif", idRt: null })).toBe(false);
	});

	it("baris user tak ada → TIDAK digerbang", () => {
		// Bukan fail-closed dengan sengaja: tak ada baris berarti tak ada status,
		// dan pemanggil (layout) sudah menyuplai status dari SESI untuk kasus ini.
		// Menggerbang `null` akan mengunci warga aktif yang barisnya belum
		// tersinkron, padahal token sesinya jelas `aktif`.
		expect(perluLengkapiData(null)).toBe(false);
		expect(perluLengkapiData(undefined)).toBe(false);
	});

	// Pengurus RW org-wide: tak punya id_rt sama sekali. Digerbang berarti
	// mengunci akun yang sudah sah — sama kelasnya dengan superadmin.
	it("pengurus rw TIDAK digerbang meski tanpa id_rt", () => {
		expect(perluLengkapiData({ status: "aktif", idRt: null, role: "rw" })).toBe(
			false,
		);
	});

	// Bahkan saat pending, rw TIDAK digerbang form RT+nama: dia memang tak punya
	// RT. Menggerbangnya berarti memaksanya memilih RT, dan `setKlaimIdentitas`
	// akan MENYIMPAN id_rt palsu ke barisnya — lebih buruk dari masalah semula.
	// Penjagaan rw-pending ada di rute kas RW (403), bukan di sini.
	it("rw pending TIDAK digerbang form — RT-nya bukan satu RT", () => {
		expect(
			perluLengkapiData({ status: "pending", idRt: null, role: "rw" }),
		).toBe(false);
	});

	it("nama hanya spasi dihitung kosong", () => {
		expect(
			perluLengkapiData({ status: "pending", idRt: "02", namaKlaim: " " }),
		).toBe(true);
		expect(
			perluLengkapiData({ status: "pending", idRt: "02", namaKlaim: " A " }),
		).toBe(false);
	});
});
