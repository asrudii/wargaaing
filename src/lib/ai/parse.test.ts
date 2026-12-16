import { describe, expect, it } from "vitest";
import { extractJsonObject } from "./parse";

describe("extractJsonObject", () => {
	it("parses a plain JSON object", () => {
		const r = extractJsonObject('{"a":1,"b":"x"}') as Record<string, unknown>;
		expect(r.a).toBe(1);
		expect(r.b).toBe("x");
	});

	it("ignores prose around the object", () => {
		const r = extractJsonObject(
			'Here you go:\n{"no_kk":"123","anggota":[]}\nDone.',
		) as Record<string, unknown>;
		expect(r.no_kk).toBe("123");
	});

	it("handles braces inside strings", () => {
		const r = extractJsonObject('{"note":"a } b { c"}') as Record<
			string,
			unknown
		>;
		expect(r.note).toBe("a } b { c");
	});

	it("salvages an object truncated mid-array (token cap)", () => {
		// Cut off partway through the 2nd member — the classic Groq failure.
		const truncated = `{
			"no_kk": "3204xxxx",
			"anggota": [
				{ "nik": "111", "nama_lengkap": "A" },
				{ "nik": "222", "nama_lengkap": "B`;
		const r = extractJsonObject(truncated) as {
			no_kk: string;
			anggota: unknown[];
		};
		expect(r.no_kk).toBe("3204xxxx");
		// At least the first complete member survives.
		expect(Array.isArray(r.anggota)).toBe(true);
		expect(r.anggota.length).toBeGreaterThanOrEqual(1);
	});

	it("throws when there is no object at all", () => {
		expect(() => extractJsonObject("no json here")).toThrow();
	});
});
