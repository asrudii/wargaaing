import { describe, expect, it } from "vitest";
import { umur } from "./dashboard";

describe("umur", () => {
	const now = new Date("2026-08-17");

	it("computes whole years", () => {
		expect(umur("1985-08-17", now)).toBe(41);
		expect(umur("2020-01-01", now)).toBe(6);
	});

	it("accounts for birthday not yet reached this year", () => {
		expect(umur("2000-12-31", now)).toBe(25);
	});

	it("returns null for unparseable dates", () => {
		expect(umur("", now)).toBe(null);
		expect(umur("bukan-tanggal", now)).toBe(null);
	});
});
