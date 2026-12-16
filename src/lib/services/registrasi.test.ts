import { describe, expect, it } from "vitest";
import {
	keputusanRegistrasiSchema,
	klaimWargaSchema,
} from "@/lib/schemas/registrasi";

const klaim = {
	id_rt: "01",
	no_kk: "3204010101010001",
	nik: "3204010101010002",
	nama: "Asep Rudi",
	no_hp: "081234567890",
};

describe("klaimWargaSchema", () => {
	it("menerima klaim lengkap", () => {
		expect(klaimWargaSchema.safeParse(klaim).success).toBe(true);
	});

	it("menolak id_rt kosong", () => {
		expect(klaimWargaSchema.safeParse({ ...klaim, id_rt: "" }).success).toBe(
			false,
		);
	});

	it("menolak No. KK bukan 16 digit", () => {
		expect(
			klaimWargaSchema.safeParse({ ...klaim, no_kk: "320401" }).success,
		).toBe(false);
	});

	it("menolak NIK berisi huruf", () => {
		expect(
			klaimWargaSchema.safeParse({ ...klaim, nik: "abcdefghijklmnop" }).success,
		).toBe(false);
	});

	it("menolak nama terlalu pendek", () => {
		expect(klaimWargaSchema.safeParse({ ...klaim, nama: "A" }).success).toBe(
			false,
		);
	});

	it("menolak no HP tidak valid", () => {
		expect(
			klaimWargaSchema.safeParse({ ...klaim, no_hp: "12345" }).success,
		).toBe(false);
	});

	it("menerima no HP format +62", () => {
		expect(
			klaimWargaSchema.safeParse({ ...klaim, no_hp: "+6281234567890" }).success,
		).toBe(true);
	});
});

describe("keputusanRegistrasiSchema", () => {
	it("menerima persetujuan tanpa catatan", () => {
		const r = keputusanRegistrasiSchema.safeParse({
			email: "warga@contoh.id",
			keputusan: "aktif",
		});
		expect(r.success).toBe(true);
	});

	it("menolak penolakan tanpa alasan", () => {
		// Alasan wajib saat menolak: warga harus tahu kenapa, bukan ditolak diam-diam.
		const r = keputusanRegistrasiSchema.safeParse({
			email: "warga@contoh.id",
			keputusan: "ditolak",
		});
		expect(r.success).toBe(false);
	});

	it("menerima penolakan dengan alasan", () => {
		const r = keputusanRegistrasiSchema.safeParse({
			email: "warga@contoh.id",
			keputusan: "ditolak",
			catatan: "NIK bukan warga RT ini",
		});
		expect(r.success).toBe(true);
	});

	it("menolak email tidak valid", () => {
		const r = keputusanRegistrasiSchema.safeParse({
			email: "bukan-email",
			keputusan: "aktif",
		});
		expect(r.success).toBe(false);
	});

	it("menolak keputusan di luar aktif/ditolak", () => {
		const r = keputusanRegistrasiSchema.safeParse({
			email: "warga@contoh.id",
			keputusan: "pending",
		});
		expect(r.success).toBe(false);
	});
});
