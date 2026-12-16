import { describe, expect, it } from "vitest";
import { MAKS_UKURAN_BERKAS } from "@/lib/schemas/dokumen";
import { maskNik, ukuranBerkas } from "@/lib/utils";

/**
 * `ukuranBerkas` dipakai kartu dokumen untuk menampilkan ukuran berkas.
 * Basisnya HARUS sama dengan yang ditegakkan server (`MAKS_UKURAN_BERKAS`,
 * basis 1024) — kalau UI memakai basis 1000, berkas yang ditolak server tampil
 * sebagai angka yang masih di bawah batas dan pengurus melihat penolakan yang
 * tidak masuk akal.
 */
describe("ukuranBerkas", () => {
	it("byte tanpa desimal", () => {
		expect(ukuranBerkas(0)).toBe("0 B");
		expect(ukuranBerkas(900)).toBe("900 B");
		expect(ukuranBerkas(1023)).toBe("1.023 B");
	});

	it("KB dan MB pakai koma desimal gaya id-ID", () => {
		expect(ukuranBerkas(1024)).toBe("1 KB");
		expect(ukuranBerkas(1536)).toBe("1,5 KB");
		expect(ukuranBerkas(1024 * 1024)).toBe("1 MB");
		expect(ukuranBerkas(8.4 * 1024 * 1024)).toBe("8,4 MB");
	});

	// Diambil dari konstanta, bukan angka tetap: batasnya sudah pernah berubah
	// (10 MB → 2 MB) dan tes yang menuliskan angkanya sendiri ikut basi.
	it("batas unggah server tampil bulat tanpa desimal", () => {
		expect(ukuranBerkas(MAKS_UKURAN_BERKAS)).toBe(
			`${MAKS_UKURAN_BERKAS / 1024 / 1024} MB`,
		);
	});

	it("nilai rusak tidak menghasilkan NaN di layar", () => {
		expect(ukuranBerkas(Number.NaN)).toBe("0 B");
		expect(ukuranBerkas(-5)).toBe("0 B");
	});
});

/**
 * `maskNik` ada di jalur keamanan: nilainya jadi prop server component, dan
 * prop itu ikut terserialkan ke payload RSC — terbaca di HTML siapa pun yang
 * membuka /dashboard. Jadi kontraknya bukan "biasanya menyamarkan", tapi
 * "TIDAK PERNAH mengembalikan nilai utuh", termasuk saat NIK-nya cacat/pendek.
 */
describe("maskNik", () => {
	it("NIK 16 digit: sisakan 4 depan + 4 belakang", () => {
		expect(maskNik("3201010101010002")).toBe(`3201${"•".repeat(8)}0002`);
	});

	it("NIK 12-15 digit juga pakai 4+4", () => {
		expect(maskNik("123456789012")).toBe(`1234${"•".repeat(4)}9012`);
		expect(maskNik("123456789012345")).toBe(`1234${"•".repeat(7)}2345`);
	});

	it("NIK 8-11 digit: 3 depan + 3 belakang, sisa disamarkan", () => {
		expect(maskNik("12345678")).toBe("123••678");
		expect(maskNik("123456789")).toBe("123•••789");
		expect(maskNik("12345678901")).toBe("123•••••901");
	});

	it("NIK 5-7 digit: 2 depan + 2 belakang", () => {
		expect(maskNik("12345")).toBe("12•45");
		expect(maskNik("1234567")).toBe("12•••67");
	});

	it("NIK 3-4 digit: 1 depan + 1 belakang", () => {
		expect(maskNik("123")).toBe("1•3");
		expect(maskNik("1234")).toBe("1••4");
	});

	it("NIK 1-2 digit: seluruhnya disamarkan", () => {
		expect(maskNik("1")).toBe("•");
		expect(maskNik("12")).toBe("••");
	});

	it("string kosong tetap kosong (bukan 'Belum diisi' — itu tugas pemanggil)", () => {
		expect(maskNik("")).toBe("");
	});

	/**
	 * Kontrak inti. Diuji menyeluruh supaya perubahan rumus di masa depan tak
	 * diam-diam meloloskan nilai utuh — bug ini pernah ada untuk NIK 8 digit
	 * (4 depan + 4 belakang = seluruh string, nol karakter disamarkan).
	 */
	it("TIDAK PERNAH mengembalikan nilai utuh, untuk semua panjang 1..24", () => {
		for (let n = 1; n <= 24; n++) {
			const nik = "1234567890".repeat(3).slice(0, n);
			const hasil = maskNik(nik);
			expect(hasil, `panjang ${n}`).not.toBe(nik);
			expect(hasil, `panjang ${n}`).toContain("•");
			expect(hasil.length, `panjang ${n}`).toBe(nik.length);
		}
	});

	it("selalu menyisakan minimal satu karakter tersamar", () => {
		for (let n = 1; n <= 24; n++) {
			const nik = "9".repeat(n);
			const bintang = (maskNik(nik).match(/•/g) ?? []).length;
			expect(bintang, `panjang ${n}`).toBeGreaterThanOrEqual(1);
		}
	});
});
