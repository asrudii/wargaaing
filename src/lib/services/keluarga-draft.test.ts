import { describe, expect, it } from "vitest";
import {
	firstIncompleteStep,
	STEP_ANGGOTA,
	STEP_DATA_KELUARGA,
} from "@/lib/services/keluarga-draft";

/** A submittable draft; individual tests knock one field out at a time. */
function validDraft() {
	return {
		no_kk: "1234567890123456",
		alamat: "Jl. Mawar 12",
		blok_gang: "",
		status_kepemilikan_rumah: "Milik Sendiri",
		no_telepon_kk: "",
		email_kk: "",
		consent_pdp: false,
		anggota: [
			{
				nik: "1234567890123456",
				nama_lengkap: "Budi Santoso",
				jenis_kelamin: "Laki-laki",
				tempat_lahir: "Bandung",
				tanggal_lahir: "1990-01-01",
				agama: "Islam",
				pendidikan_terakhir: "Diploma IV/Strata I",
				jenis_pekerjaan: "Karyawan Swasta",
				golongan_darah: "Tidak Tahu",
				status_perkawinan: "Kawin Tercatat",
				status_hubungan_dalam_keluarga: "Kepala Keluarga",
				kewarganegaraan: "WNI",
				no_paspor: "",
				no_kitas_kitap: "",
				nama_ayah: "Santoso",
				nama_ibu: "Sri",
				no_telepon: "",
			},
		],
	};
}

describe("firstIncompleteStep", () => {
	it("returns null when every required field is present", () => {
		expect(firstIncompleteStep(validDraft())).toBeNull();
	});

	it("ignores unchecked consent — it is answered on Review itself", () => {
		// Regression: consent counting as incomplete would bounce the user back to
		// step 0 the moment they landed on Review, making submit unreachable.
		expect(
			firstIncompleteStep({ ...validDraft(), consent_pdp: false }),
		).toBeNull();
	});

	it("points at step 0 for an empty No. KK", () => {
		expect(firstIncompleteStep({ ...validDraft(), no_kk: "" })).toBe(
			STEP_DATA_KELUARGA,
		);
	});

	it("points at step 0 for a short No. KK", () => {
		expect(firstIncompleteStep({ ...validDraft(), no_kk: "123" })).toBe(
			STEP_DATA_KELUARGA,
		);
	});

	it("points at step 0 for an empty address", () => {
		expect(firstIncompleteStep({ ...validDraft(), alamat: "" })).toBe(
			STEP_DATA_KELUARGA,
		);
	});

	it("points at step 1 for a member missing a name", () => {
		const d = validDraft();
		d.anggota[0].nama_lengkap = "";
		expect(firstIncompleteStep(d)).toBe(STEP_ANGGOTA);
	});

	it("points at step 1 for a member missing a NIK", () => {
		const d = validDraft();
		d.anggota[0].nik = "";
		expect(firstIncompleteStep(d)).toBe(STEP_ANGGOTA);
	});

	it("prefers step 0 when both steps are incomplete", () => {
		const d = validDraft();
		d.no_kk = "";
		d.anggota[0].nama_lengkap = "";
		expect(firstIncompleteStep(d)).toBe(STEP_DATA_KELUARGA);
	});

	it("flags the corrupt-draft case: wholly empty values", () => {
		// The audit's reproduction — step said Review, data was blank.
		expect(firstIncompleteStep({ anggota: [] })).toBe(STEP_DATA_KELUARGA);
	});

	it("flags a member list with no head of family", () => {
		const d = validDraft();
		d.anggota[0].status_hubungan_dalam_keluarga = "Anak";
		expect(firstIncompleteStep(d)).toBe(STEP_ANGGOTA);
	});

	it("does not throw on junk input", () => {
		expect(firstIncompleteStep(null)).toBe(STEP_DATA_KELUARGA);
		expect(firstIncompleteStep("nonsense")).toBe(STEP_DATA_KELUARGA);
	});
});
