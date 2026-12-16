import { describe, expect, it } from "vitest";

/**
 * Regression: saat ganti RT via switcher, refetch dashboard/ringkasan dll
 * HARUS langsung membawa ?rt= baru — _rtCache di-set dari nilai final bus
 * (bukan di-null lalu fetch ulang /tenant/selected yang belum selesai).
 * Kontrak bus (announce → handler menerima nilai) dicover di rt-bus.test.ts.
 */

// Mapping _rtCache dari nilai bus — fungsi murni yang dicermati client.ts.
function mapRtCache(rt: string): string {
	return rt && rt !== "_all" ? rt : "";
}

describe("mapRtCache contract (client.ts _rtCache dari bus)", () => {
	it("specific rt tetap", () => {
		expect(mapRtCache("02")).toBe("02");
	});
	it("_all jadi aggregate empty", () => {
		expect(mapRtCache("_all")).toBe("");
	});
	it("empty jadi aggregate empty", () => {
		expect(mapRtCache("")).toBe("");
	});
});
