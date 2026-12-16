import { describe, expect, it } from "vitest";
import {
	anggotaSchema,
	keluargaUpdateSchema,
	statusTinggalSchema,
	wargaUpdateSchema,
} from "@/lib/schemas/keluarga";

const validAnggota = {
	nik: "3201011708850001",
	nama_lengkap: "Budi",
	jenis_kelamin: "Laki-laki",
	tempat_lahir: "Bandung",
	tanggal_lahir: "1985-08-17",
	agama: "Islam",
	pendidikan_terakhir: "SLTA/Sederajat",
	jenis_pekerjaan: "Karyawan Swasta",
	status_perkawinan: "Kawin Tercatat",
	status_hubungan_dalam_keluarga: "Kepala Keluarga",
	nama_ayah: "Ayah",
	nama_ibu: "Ibu",
};

/** §6.2 full warga fields: education/job required, WNA conditional docs. */
describe("anggotaSchema §6.2 fields", () => {
	it("accepts a WNI without immigration docs", () => {
		const r = anggotaSchema.safeParse(validAnggota);
		expect(r.success).toBe(true);
	});

	it("defaults golongan_darah and kewarganegaraan", () => {
		const r = anggotaSchema.parse(validAnggota);
		expect(r.golongan_darah).toBe("Tidak Tahu");
		expect(r.kewarganegaraan).toBe("WNI");
	});

	it("requires jenis_pekerjaan", () => {
		const r = anggotaSchema.safeParse({ ...validAnggota, jenis_pekerjaan: "" });
		expect(r.success).toBe(false);
	});

	it("rejects an out-of-enum pendidikan", () => {
		const r = anggotaSchema.safeParse({
			...validAnggota,
			pendidikan_terakhir: "S5",
		});
		expect(r.success).toBe(false);
	});

	it("rejects a WNA with no paspor and no KITAS", () => {
		const r = anggotaSchema.safeParse({
			...validAnggota,
			kewarganegaraan: "WNA",
		});
		expect(r.success).toBe(false);
	});

	it("accepts a WNA carrying a paspor", () => {
		const r = anggotaSchema.safeParse({
			...validAnggota,
			kewarganegaraan: "WNA",
			no_paspor: "X1234567",
		});
		expect(r.success).toBe(true);
	});
});

/** M2 PATCH schemas: partial (only-changed fields) + field validation (§6.1/§6.2). */
describe("keluargaUpdateSchema", () => {
	it("accepts a single changed field (partial)", () => {
		const r = keluargaUpdateSchema.safeParse({ alamat: "Jl. Baru No. 1" });
		expect(r.success).toBe(true);
	});

	it("accepts empty patch (no-op)", () => {
		expect(keluargaUpdateSchema.safeParse({}).success).toBe(true);
	});

	it("rejects an invalid rumah-ownership enum", () => {
		const r = keluargaUpdateSchema.safeParse({
			status_kepemilikan_rumah: "Ngontrak",
		});
		expect(r.success).toBe(false);
	});

	it("allows blank email but rejects a malformed one", () => {
		expect(keluargaUpdateSchema.safeParse({ email_kk: "" }).success).toBe(true);
		expect(
			keluargaUpdateSchema.safeParse({ email_kk: "bukan-email" }).success,
		).toBe(false);
	});
});

describe("wargaUpdateSchema", () => {
	it("accepts a single changed field (partial)", () => {
		expect(
			wargaUpdateSchema.safeParse({ no_telepon: "081234567890" }).success,
		).toBe(true);
	});

	it("rejects a nonsense phone number", () => {
		expect(wargaUpdateSchema.safeParse({ no_telepon: "0812" }).success).toBe(
			false,
		);
	});

	it("rejects a bad date format", () => {
		const r = wargaUpdateSchema.safeParse({ tanggal_lahir: "01-01-1990" });
		expect(r.success).toBe(false);
	});

	it("rejects an out-of-enum agama", () => {
		expect(wargaUpdateSchema.safeParse({ agama: "Pastafarian" }).success).toBe(
			false,
		);
	});
});

/** Flow D lifecycle schema (§7.5). */
describe("statusTinggalSchema", () => {
	it("accepts a past-dated Pindah", () => {
		const r = statusTinggalSchema.safeParse({
			status_tinggal: "Pindah",
			tanggal_status_tinggal: "2025-01-15",
			keterangan_status: "Pindah ke RT 05",
		});
		expect(r.success).toBe(true);
	});

	it("rejects a future date", () => {
		const r = statusTinggalSchema.safeParse({
			status_tinggal: "Meninggal",
			tanggal_status_tinggal: "2999-01-01",
		});
		expect(r.success).toBe(false);
	});

	it("rejects a status outside Pindah/Meninggal", () => {
		const r = statusTinggalSchema.safeParse({
			status_tinggal: "Merantau",
			tanggal_status_tinggal: "2025-01-15",
		});
		expect(r.success).toBe(false);
	});
});
