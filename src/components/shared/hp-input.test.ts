import { describe, expect, it } from "vitest";

/**
 * Logika filter HpInput, disalin dari components/shared/digits-input.tsx.
 *
 * Komponennya sendiri tidak bisa diuji di sini: ia mengimpor `@/components/ui/input`
 * → React → node_modules yang tidak ada di VPS. Yang diuji adalah ATURAN-nya:
 * buang huruf & simbol, tapi izinkan +, spasi, -, (, ) karena orang menulis nomor
 * dengan gaya berbeda. `+` hanya sah di posisi pertama.
 *
 * Kalau aturan di komponen berubah, test ini harus ikut berubah — itulah gunanya.
 */
function bersihkan(mentah: string, maxLength = 20): string {
	const plus = mentah.startsWith("+") ? "+" : "";
	return (plus + mentah.replace(/[^\d\s()+-]/g, "").replace(/\+/g, "")).slice(
		0,
		maxLength,
	);
}

describe("HpInput — filter ketikan", () => {
	it("buang huruf", () => {
		expect(bersihkan("0812abc3456")).toBe("08123456");
	});

	it("buang simbol aneh", () => {
		expect(bersihkan("0812!@#3456")).toBe("08123456");
	});

	it("izinkan gaya menulis: spasi, strip, kurung", () => {
		expect(bersihkan("0812-3456-7890")).toBe("0812-3456-7890");
		expect(bersihkan("(0812) 3456 7890")).toBe("(0812) 3456 7890");
	});

	it("izinkan +62 di depan", () => {
		expect(bersihkan("+62 812-3456-7890")).toBe("+62 812-3456-7890");
	});

	it("buang + yang bukan di posisi pertama", () => {
		expect(bersihkan("0812+3456")).toBe("08123456");
	});

	it("potong di maxLength", () => {
		expect(bersihkan("0".repeat(40)).length).toBe(20);
		expect(bersihkan("08123456789012345678").length).toBe(20);
	});

	it("nomor +62 bergaya lengkap TIDAK terpotong", () => {
		// Batas 16 dulu memotong angka terakhir nomor yang sah.
		expect(bersihkan("+62 812-3456-7890")).toBe("+62 812-3456-7890");
	});

	it("teks sampah total jadi kosong", () => {
		expect(bersihkan("abcdef")).toBe("");
	});

	it("nilai bersih dilewatkan apa adanya", () => {
		expect(bersihkan("081234567890")).toBe("081234567890");
	});
});
