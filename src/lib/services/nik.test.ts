import { describe, expect, it } from "vitest";
import { nikMismatch, nikWarning, parseNik } from "@/lib/services/nik";

// Fixed "now" so century resolution is deterministic in tests.
const NOW = new Date("2026-01-01T00:00:00Z");

describe("parseNik", () => {
	it("returns null for a non-16-digit input", () => {
		expect(parseNik("123", NOW)).toBeNull();
		expect(parseNik("32170424119500", NOW)).toBeNull(); // 14 digits
		expect(parseNik("abcdefghijklmnop", NOW)).toBeNull();
	});

	it("parses a male NIK (day not offset)", () => {
		// area 320101 · 170885 · 0001 → 17 Aug 1985, laki-laki
		const r = parseNik("3201011708850001", NOW);
		expect(r).toEqual({
			tanggalLahir: "1985-08-17",
			jenisKelamin: "Laki-laki",
		});
	});

	it("parses a female NIK (+40 on the day)", () => {
		// day 17 + 40 = 57 → 570885 → 17 Aug 1985, perempuan
		const r = parseNik("3201015708850001", NOW);
		expect(r).toEqual({
			tanggalLahir: "1985-08-17",
			jenisKelamin: "Perempuan",
		});
	});

	it("resolves century: YY after current maps to 1900s", () => {
		// yy=99, current yy=26 → 99 > 26 → 1999
		const r = parseNik("3201011708990001", NOW);
		expect(r?.tanggalLahir).toBe("1999-08-17");
	});

	it("resolves century: YY at/under current maps to 2000s", () => {
		// yy=10 ≤ 26 → 2010
		const r = parseNik("3201011708100001", NOW);
		expect(r?.tanggalLahir).toBe("2010-08-17");
	});

	it("flags an impossible date as null tanggalLahir but keeps sex", () => {
		// month 13 → invalid date, still 16 digits
		const r = parseNik("3201011713850001", NOW);
		expect(r?.tanggalLahir).toBeNull();
		expect(r?.jenisKelamin).toBe("Laki-laki");
	});
});

describe("nikMismatch / nikWarning", () => {
	const nik = "3201011708850001"; // 17 Aug 1985, Laki-laki

	it("no mismatch when entered data agrees", () => {
		const m = nikMismatch(nik, "1985-08-17", "Laki-laki", NOW);
		expect(m).toEqual({ tanggalLahir: false, jenisKelamin: false });
		expect(nikWarning(nik, "1985-08-17", "Laki-laki", NOW)).toBeNull();
	});

	it("flags a date mismatch", () => {
		const m = nikMismatch(nik, "1990-01-01", "Laki-laki", NOW);
		expect(m?.tanggalLahir).toBe(true);
		expect(nikWarning(nik, "1990-01-01", "Laki-laki", NOW)).toContain(
			"17-08-1985",
		);
	});

	it("flags a sex mismatch", () => {
		const m = nikMismatch(nik, "1985-08-17", "Perempuan", NOW);
		expect(m?.jenisKelamin).toBe(true);
	});

	it("returns null (no warning) when the NIK is too short to parse", () => {
		expect(nikMismatch("320", "1985-08-17", "Laki-laki", NOW)).toBeNull();
		expect(nikWarning("320", "1985-08-17", "Laki-laki", NOW)).toBeNull();
	});
});
