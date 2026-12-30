import { describe, expect, it } from "vitest";
import {
	anggotaSchema,
	keluargaCreateSchema,
	MAKS_ALAMAT,
	MAKS_NAMA,
} from "./keluarga";

/**
 * Batas panjang field teks bebas.
 *
 * Sheet adalah SATU-SATUNYA storage erte. Tanpa batas, satu kiriman berisi
 * paragraf 50.000 karakter masuk utuh dan menggandakan ukuran sheet. Sebelumnya
 * hanya No. HP yang dibatasi; nama/alamat/tempat lahir/pekerjaan/nama ortu bebas.
 */

const anggota = {
	nik: "3201010101010001",
	nama_lengkap: "Budi Santoso",
	jenis_kelamin: "Laki-laki",
	tempat_lahir: "Bandung",
	tanggal_lahir: "1990-01-15",
	agama: "Islam",
	pendidikan_terakhir: "SLTA/Sederajat",
	jenis_pekerjaan: "Karyawan Swasta",
	status_perkawinan: "Kawin Tercatat",
	status_hubungan_dalam_keluarga: "Kepala Keluarga",
	nama_ayah: "Slamet",
	nama_ibu: "Sri",
};

describe("anggotaSchema — batas panjang teks bebas", () => {
	it("terima nama wajar", () => {
		expect(anggotaSchema.safeParse(anggota).success).toBe(true);
	});

	it("tolak nama 5000 huruf", () => {
		const r = anggotaSchema.safeParse({
			...anggota,
			nama_lengkap: "A".repeat(5000),
		});
		expect(r.success).toBe(false);
	});

	it("tolak tempat lahir 5000 huruf", () => {
		const r = anggotaSchema.safeParse({
			...anggota,
			tempat_lahir: "B".repeat(5000),
		});
		expect(r.success).toBe(false);
	});

	it("tolak pekerjaan 5000 huruf", () => {
		const r = anggotaSchema.safeParse({
			...anggota,
			jenis_pekerjaan: "C".repeat(5000),
		});
		expect(r.success).toBe(false);
	});

	it("tolak nama ayah/ibu 5000 huruf", () => {
		expect(
			anggotaSchema.safeParse({ ...anggota, nama_ayah: "D".repeat(5000) })
				.success,
		).toBe(false);
		expect(
			anggotaSchema.safeParse({ ...anggota, nama_ibu: "E".repeat(5000) })
				.success,
		).toBe(false);
	});

	it("tolak No. paspor 5000 huruf", () => {
		const r = anggotaSchema.safeParse({
			...anggota,
			kewarganegaraan: "WNA",
			no_paspor: "F".repeat(5000),
		});
		expect(r.success).toBe(false);
	});

	it("terima tepat di batas, tolak satu di atasnya", () => {
		expect(
			anggotaSchema.safeParse({
				...anggota,
				nama_lengkap: "A".repeat(MAKS_NAMA),
			}).success,
		).toBe(true);
		expect(
			anggotaSchema.safeParse({
				...anggota,
				nama_lengkap: "A".repeat(MAKS_NAMA + 1),
			}).success,
		).toBe(false);
	});
});

describe("keluargaCreateSchema — batas alamat", () => {
	const kk = {
		no_kk: "3201010101010001",
		alamat: "Jl. Merdeka No. 10",
		status_kepemilikan_rumah: "Milik Sendiri",
		consent_pdp: true as const,
		anggota: [anggota],
	};

	it("terima alamat wajar", () => {
		expect(keluargaCreateSchema.safeParse(kk).success).toBe(true);
	});

	it("tolak alamat 5000 huruf", () => {
		const r = keluargaCreateSchema.safeParse({
			...kk,
			alamat: "X".repeat(5000),
		});
		expect(r.success).toBe(false);
	});

	it("terima tepat di batas", () => {
		expect(
			keluargaCreateSchema.safeParse({ ...kk, alamat: "X".repeat(MAKS_ALAMAT) })
				.success,
		).toBe(true);
	});
});
