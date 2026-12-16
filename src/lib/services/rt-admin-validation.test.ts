import { describe, expect, it } from "vitest";
import { tambahRtSchemaLike } from "./rt-admin-validation";

// Validasi ID RT & deteksi duplikat dipisah murni supaya bisa dites tanpa
// Google Sheets. Service memakai fungsi-fungsi ini.
describe("validasi tambah RT", () => {
	it("id_rt valid: huruf kecil, angka, -, _ (maks 10)", () => {
		expect(tambahRtSchemaLike("03")).toBe(true);
		expect(tambahRtSchemaLike("rt-05")).toBe(true);
		expect(tambahRtSchemaLike("x_y9")).toBe(true);
	});
	it("id_rt ditolak: kosong, terlalu panjang, karakter aneh", () => {
		expect(tambahRtSchemaLike("")).toBe(false);
		expect(tambahRtSchemaLike("a".repeat(11))).toBe(false);
		expect(tambahRtSchemaLike("RT 03")).toBe(false); // spasi
		expect(tambahRtSchemaLike("../etc")).toBe(false);
		expect(tambahRtSchemaLike("RẠ")).toBe(false);
	});
});
