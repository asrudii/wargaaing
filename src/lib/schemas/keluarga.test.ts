import { describe, expect, it } from "vitest";
import { keluargaCreateSchema } from "./keluarga";

const base = {
	no_kk: "3201010101010001",
	alamat: "Jl. Mawar 1",
	status_kepemilikan_rumah: "Milik Sendiri" as const,
	no_telepon_kk: "+6281234567890",
	consent_pdp: true as const,
	anggota: [
		{
			nik: "3201010101850001",
			nama_lengkap: "Budi",
			jenis_kelamin: "Laki-laki" as const,
			tempat_lahir: "Bandung",
			tanggal_lahir: "1985-08-17",
			agama: "Islam" as const,
			pendidikan_terakhir: "SLTA/Sederajat" as const,
			jenis_pekerjaan: "Karyawan Swasta",
			status_perkawinan: "Kawin Tercatat" as const,
			status_hubungan_dalam_keluarga: "Kepala Keluarga" as const,
			nama_ayah: "Ayah",
			nama_ibu: "Ibu",
		},
	],
};

describe("keluargaCreateSchema", () => {
	it("accepts a valid KK with one Kepala Keluarga", () => {
		expect(keluargaCreateSchema.safeParse(base).success).toBe(true);
	});

	it("rejects 15-digit NIK", () => {
		const bad = { ...base, anggota: [{ ...base.anggota[0], nik: "320101" }] };
		expect(keluargaCreateSchema.safeParse(bad).success).toBe(false);
	});

	it("rejects when no Kepala Keluarga", () => {
		const bad = {
			...base,
			anggota: [
				{ ...base.anggota[0], status_hubungan_dalam_keluarga: "Anak" as const },
			],
		};
		expect(keluargaCreateSchema.safeParse(bad).success).toBe(false);
	});

	it("rejects unchecked consent", () => {
		const bad = { ...base, consent_pdp: false as unknown as true };
		expect(keluargaCreateSchema.safeParse(bad).success).toBe(false);
	});

	it("accepts a KK without phone (no_telepon_kk optional)", () => {
		const { no_telepon_kk: _omit, ...noPhone } = base;
		expect(keluargaCreateSchema.safeParse(noPhone).success).toBe(true);
	});

	it("rejects a nonsense phone but accepts dashes/spaces", () => {
		expect(
			keluargaCreateSchema.safeParse({ ...base, no_telepon_kk: "12345" })
				.success,
		).toBe(false);
		expect(
			keluargaCreateSchema.safeParse({
				...base,
				no_telepon_kk: "+62 812-3456-7890",
			}).success,
		).toBe(true);
	});
});
