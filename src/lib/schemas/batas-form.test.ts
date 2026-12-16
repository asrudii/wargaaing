import { describe, expect, it } from "vitest";
import { daftarAkunSchema } from "./akun";
import { klaimWargaSchema } from "./registrasi";

/**
 * Batas dua form yang sering tertukar:
 *
 *   /daftar   -> HANYA bikin akun (nama, username, email, kata sandi).
 *   /lengkapi -> data warga: RT, nama sesuai KTP, KK, NIK, No. HP.
 *
 * Register = dua langkah itu. Gerbang `perluLengkapiData()` memantulkan SEMUA
 * akun `pending` ke /lengkapi setelah klik Daftar, jadi menaruh KK/NIK/HP juga
 * di /daftar = warga mengisi dua kali dan isian pertama tak pernah dipakai.
 *
 * No. HP di /lengkapi divalidasi KETAT: hanya digit, format 08xx/+628xx/628xx.
 * Bukan bebas karakter. Normalisasi tetap jalan (buang spasi/strip, +62 -> 0)
 * supaya "0812-3456-7890" tidak ditolak hanya karena stripnya.
 */

const akun = {
	nama: "Uji Coba",
	username: "ujicoba",
	email: "uji@x.test",
	kata_sandi: "Rahasia123",
};

// Form /lengkapi selalu mengirim keempat field (kosong = "").
const klaim = { id_rt: "01", nama: "Uji Coba", no_kk: "", nik: "", no_hp: "" };

describe("daftarAkunSchema — hanya bikin akun", () => {
	it("tanpa KK/NIK/HP: sah", () => {
		expect(daftarAkunSchema.safeParse(akun).success).toBe(true);
	});

	it("KK/NIK/HP yang ikut terkirim DIBUANG, tidak ikut tersimpan", () => {
		const r = daftarAkunSchema.safeParse({
			...akun,
			no_kk: "3201010101010001",
			nik: "3201010101010002",
			no_hp: "081234567890",
		});
		expect(r.success).toBe(true);
		if (r.success) {
			expect("no_kk" in r.data).toBe(false);
			expect("nik" in r.data).toBe(false);
			expect("no_hp" in r.data).toBe(false);
		}
	});
});

describe("klaimWargaSchema (/lengkapi) — No. HP ketat tapi gaya bebas", () => {
	it("HP kosong: sah (opsional)", () => {
		expect(klaimWargaSchema.safeParse({ ...klaim, no_hp: "" }).success).toBe(
			true,
		);
	});

	it.each(["081234567890", "+62 812-3456-7890", "0812-3456-7890"])(
		"terima %s",
		(hp) => {
			expect(klaimWargaSchema.safeParse({ ...klaim, no_hp: hp }).success).toBe(
				true,
			);
		},
	);

	it("normalisasi +62/spasi/strip jadi 08xx", () => {
		const r = klaimWargaSchema.safeParse({
			...klaim,
			no_hp: "+62 812-3456-7890",
		});
		expect(r.success).toBe(true);
		if (r.success) expect(r.data.no_hp).toBe("081234567890");
	});

	it.each(["abcdefghij", "12345", "0812 3456 7890 ext 12"])(
		"tolak %s",
		(hp) => {
			expect(klaimWargaSchema.safeParse({ ...klaim, no_hp: hp }).success).toBe(
				false,
			);
		},
	);

	it("250 karakter kotor: DITOLAK", () => {
		expect(
			klaimWargaSchema.safeParse({
				...klaim,
				no_hp: "abc!!@@##" + "8".repeat(250),
			}).success,
		).toBe(false);
	});
});

describe("klaimWargaSchema (/lengkapi) — KK/NIK opsional", () => {
	it("kosong: sah", () => {
		expect(klaimWargaSchema.safeParse({ ...klaim }).success).toBe(true);
	});

	it("16 digit: sah", () => {
		const r = klaimWargaSchema.safeParse({
			...klaim,
			no_kk: "3201010101010001",
			nik: "3201010101010002",
		});
		expect(r.success).toBe(true);
	});

	it.each([
		["no_kk", "12345"],
		["nik", "32010101010100ab"],
	])("%s tidak 16 digit angka: DITOLAK", (field, nilai) => {
		expect(
			klaimWargaSchema.safeParse({ ...klaim, [field]: nilai }).success,
		).toBe(false);
	});
});
