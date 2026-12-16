import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Kontrak: `tambahRt()` harus meninggalkan sheet RT baru dalam keadaan SIAP
 * PAKAI — semua tab data + baris headernya.
 *
 * Sebelum perbaikan, blok `struktur` di rt-admin.ts membaca header dari RT
 * pertama lalu membuangnya: tidak ada satu pun tab yang ditulis. Akibatnya
 * RT baru terdaftar tapi aksi pertama warganya gagal
 * `Sheet "keluarga" has no header row`, dan tiap RT baru harus di-bootstrap
 * manual dengan scripts/init-sheet.ts.
 */

const SHEET_BARU = "SHEET-02";
const SHEET_TEMPLATE = "SHEET-01";

/** Tab data RT, urutan seperti di produksi. `users`/`rt` global — TIDAK disalin. */
const TAB_TEMPLATE: Record<string, string[]> = {
	keluarga: ["id_keluarga", "no_kk", "nama_kepala_keluarga"],
	warga: ["id_warga", "id_keluarga", "nik"],
	surat: ["id_surat", "nomor_tiket", "jenis_surat"],
	nomor_surat: ["id_surat", "dialokasikan_pada"],
	pengaturan: ["kunci", "nilai"],
	users: ["email", "nama", "role"],
	rt: ["id_rt", "nama_rt", "spreadsheet_id"],
};

const tabDibuat: string[] = [];
const headerDitulis: Array<{ range: string; values: string[][] }> = [];

vi.mock("@/lib/cache", () => ({
	cached: vi.fn(async (_key: string, loader: () => Promise<unknown>) =>
		loader(),
	),
	invalidate: vi.fn(),
}));

vi.mock("@/lib/config", async () => {
	const asli =
		await vi.importActual<typeof import("@/lib/config")>("@/lib/config");
	return {
		...asli,
		env: { ...asli.env, spreadsheetId: () => SHEET_TEMPLATE },
	};
});

vi.mock("@/lib/sheets/repo", () => ({
	getAll: async () => [
		{
			id_rt: "01",
			nama_rt: "RT 01",
			rw: "03",
			kelurahan: "Cikalong",
			spreadsheet_id: SHEET_TEMPLATE,
			is_aktif: "TRUE",
		},
	],
	append: vi.fn(async () => undefined),
	updateRows: vi.fn(async () => undefined),
}));

vi.mock("@/lib/sheets/client", () => ({
	sheetsClient: () => ({
		spreadsheets: {
			get: async ({ spreadsheetId }: { spreadsheetId: string }) => ({
				data: {
					sheets:
						spreadsheetId === SHEET_TEMPLATE
							? Object.keys(TAB_TEMPLATE).map((title) => ({
									properties: { title },
								}))
							: [{ properties: { title: "Sheet1" } }],
				},
			}),
			values: {
				batchGet: async ({
					spreadsheetId,
					ranges,
				}: {
					spreadsheetId: string;
					ranges: string[];
				}) => ({
					data: {
						valueRanges:
							spreadsheetId === SHEET_TEMPLATE
								? ranges.map((r) => {
										const tab = r.split("!")[0];
										const header = TAB_TEMPLATE[tab] ?? [];
										return header.length ? { values: [header] } : {};
									})
								: ranges.map(() => ({})),
					},
				}),
				batchUpdate: async ({
					requestBody,
				}: {
					requestBody: {
						data?: Array<{ range: string; values: string[][] }>;
					};
				}) => {
					for (const d of requestBody.data ?? []) headerDitulis.push(d);
					return { data: {} };
				},
				update: async () => ({ data: {} }),
			},
			batchUpdate: async ({
				requestBody,
			}: {
				requestBody: {
					requests?: Array<{ addSheet?: { properties: { title: string } } }>;
				};
			}) => {
				for (const r of requestBody.requests ?? []) {
					if (r.addSheet) tabDibuat.push(r.addSheet.properties.title);
				}
				return { data: {} };
			},
		},
	}),
}));

const { tambahRt } = await import("@/lib/services/rt-admin");

beforeEach(() => {
	tabDibuat.length = 0;
	headerDitulis.length = 0;
});

describe("tambahRt menyiapkan struktur sheet RT baru", () => {
	it("membuat semua tab data + header, tanpa users/rt", async () => {
		await tambahRt({
			id_rt: "02",
			nama_rt: "RT 02",
			rw: "03",
			kelurahan: "Cikalong",
			spreadsheet_id: SHEET_BARU,
		});

		expect(tabDibuat.sort()).toEqual(
			["keluarga", "nomor_surat", "pengaturan", "surat", "warga"].sort(),
		);
		expect(tabDibuat).not.toContain("users");
		expect(tabDibuat).not.toContain("rt");
	});

	it("menulis header yang sama persis dengan template", async () => {
		await tambahRt({
			id_rt: "02",
			nama_rt: "RT 02",
			rw: "03",
			kelurahan: "Cikalong",
			spreadsheet_id: SHEET_BARU,
		});

		for (const [tab, header] of Object.entries(TAB_TEMPLATE)) {
			if (tab === "users" || tab === "rt") continue;
			const tulis = headerDitulis.find((d) => d.range === `${tab}!A1`);
			expect(tulis, `header tab "${tab}" tidak ditulis`).toBeTruthy();
			expect(tulis?.values).toEqual([header]);
		}
	});

	it("tidak menulis apa pun ke template maupun tab yang sudah ada", async () => {
		await tambahRt({
			id_rt: "02",
			nama_rt: "RT 02",
			rw: "03",
			kelurahan: "Cikalong",
			spreadsheet_id: SHEET_BARU,
		});

		// `Sheet1` ada di sheet baru; header tidak boleh ditimpa ke sana.
		expect(headerDitulis.every((d) => d.range !== "Sheet1!A1")).toBe(true);
	});
});
