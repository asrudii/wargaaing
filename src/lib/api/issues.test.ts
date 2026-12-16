import { describe, expect, it } from "vitest";
import { pesanPerField } from "./issues";

/**
 * /lengkapi memvalidasi 5 field (RT, nama, KK, NIK, HP). API mengembalikan 422
 * dengan `error.issues` — SATU pesan per field. Tapi `ApiError` hanya menyimpan
 * pesan PERTAMA, jadi warga melihat satu error di bawah form, memperbaikinya,
 * menekan simpan lagi, lalu kena error berikutnya. Berulang sampai 5 kali.
 *
 * `pesanPerField` memetakan issues itu ke nama field supaya pesan muncul di
 * bawah input yang salah — sekali kirim, semua yang salah terlihat.
 */

describe("pesanPerField", () => {
	it("petakan satu issue ke field-nya", () => {
		const r = pesanPerField([
			{ path: ["no_kk"], message: "No. KK harus 16 digit angka" },
		]);
		expect(r).toEqual({ no_kk: "No. KK harus 16 digit angka" });
	});

	it("petakan BANYAK issue sekaligus — semua terlihat, bukan cuma yang pertama", () => {
		const r = pesanPerField([
			{ path: ["id_rt"], message: "Pilih RT kamu" },
			{ path: ["nama"], message: "Tulis nama lengkap sesuai KTP" },
			{ path: ["nik"], message: "NIK harus 16 digit angka" },
			{ path: ["no_hp"], message: "No. HP tidak valid (contoh: 081234567890)" },
		]);
		expect(Object.keys(r).sort()).toEqual(["id_rt", "nama", "nik", "no_hp"]);
		expect(r.no_hp).toContain("081234567890");
	});

	it("satu field beberapa issue: yang pertama menang", () => {
		const r = pesanPerField([
			{ path: ["nama"], message: "pesan pertama" },
			{ path: ["nama"], message: "pesan kedua" },
		]);
		expect(r.nama).toBe("pesan pertama");
	});

	it("masukan bukan array / kosong: hasil kosong, tidak meledak", () => {
		expect(pesanPerField(undefined)).toEqual({});
		expect(pesanPerField(null)).toEqual({});
		expect(pesanPerField([])).toEqual({});
		expect(pesanPerField("bukan array")).toEqual({});
		expect(pesanPerField([null, 42, {}])).toEqual({});
	});

	it("path bersarang: pakai segmen pertama (nama field form)", () => {
		const r = pesanPerField([
			{ path: ["anggota", 0, "nik"], message: "NIK anggota tidak sah" },
		]);
		expect(r).toEqual({ anggota: "NIK anggota tidak sah" });
	});

	it("issue tanpa message: dilewati, tidak jadi entri kosong", () => {
		const r = pesanPerField([{ path: ["nik"] }, { path: [], message: "x" }]);
		expect(r).toEqual({});
	});
});
