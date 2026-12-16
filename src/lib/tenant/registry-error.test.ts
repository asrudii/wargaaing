import { beforeEach, describe, expect, it, vi } from "vitest";
import { registryKosong } from "./registry";

/**
 * Temuan E2E 12 Sep — kenapa warga melihat daftar KK KOSONG tanpa pesan apa pun.
 *
 * `listTenants()` dulu menangkap SEMUA error lalu balas `[]`. Di mode "Semua RT"
 * aggregateFlat memakai daftar itu, jadi satu kegagalan baca registry (kuota
 * Sheets habis) berubah menjadi 200 {data: []} — UI menampilkan "tidak ada KK"
 * padahal datanya ada. Kegagalan harus tetap jadi kegagalan.
 *
 * Yang SAH balas []: registry/tabnya belum ada (Sheets 400 "Unable to parse
 * range") — itu mode satu RT, app wajib tetap hidup.
 */
describe("registry: pisahkan registry-kosong dari kegagalan baca", () => {
	beforeEach(() => vi.resetModules());

	it("Sheets 400 'Unable to parse range' = registry kosong (mode satu RT)", () => {
		expect(
			registryKosong(
				Object.assign(new Error("Unable to parse range: rt!A1:Z50"), {
					code: 400,
				}),
			),
		).toBe(true);
	});

	it("kuota habis BUKAN registry kosong — harus diteruskan", () => {
		expect(
			registryKosong(
				Object.assign(
					new Error("Quota exceeded for quota metric 'Read requests'"),
					{
						code: 429,
						response: {
							status: 429,
							data: { error: { status: "RESOURCE_EXHAUSTED" } },
						},
					},
				),
			),
		).toBe(false);
	});

	it("jaringan putus BUKAN registry kosong", () => {
		expect(
			registryKosong(
				Object.assign(new Error("fetch failed"), { code: "ENOTFOUND" }),
			),
		).toBe(false);
		expect(registryKosong(new Error("socket hang up"))).toBe(false);
	});

	it("kolom wajib hilang (400 tapi bukan 'parse range') BUKAN registry kosong", () => {
		expect(
			registryKosong(
				new Error('Registry "rt" wajib punya kolom id_rt & spreadsheet_id'),
			),
		).toBe(false);
	});

	it("null/undefined aman (tidak melempar)", () => {
		expect(registryKosong(null)).toBe(false);
		expect(registryKosong(undefined)).toBe(false);
	});
});

describe("listTenants kontrak", () => {
	it("source memakai retry kuota DAN meneruskan error non-kosong", async () => {
		const { readFileSync } = await import("node:fs");
		const src = readFileSync("src/lib/tenant/registry.ts", "utf8");

		// retry dipasang di jalur baca registry sendiri (tak lewat repo.readGrid)
		expect(src).toContain("denganRetryKuota");
		// catch lama "} catch {\n\t\treturn [];" bikin semua kegagalan jadi "kosong"
		expect(src).not.toMatch(/catch\s*\{\s*return \[\];/);
		expect(src).toContain("throw err");
	});
});
