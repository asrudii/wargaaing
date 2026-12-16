import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * init-sheet bootstrap: header definitions must match exactly what the
 * services write (header-keyed rows resolve by name). Mocked Sheets client —
 * no credentials needed.
 */

const addedTabs: { title: string; headers: string[] }[] = [];
const existingTabs = new Set<string>();

vi.mock("@/lib/sheets/client", () => ({
	envSpreadsheetId: () => "test-sheet-id",
	sheetsClient: () => ({
		spreadsheets: {
			get: vi.fn(async () => ({
				data: {
					sheets: [...existingTabs].map((t) => ({ properties: { title: t } })),
				},
			})),
			batchUpdate: vi.fn(
				async ({
					requestBody,
				}: {
					requestBody: {
						requests: Array<{ addSheet: { properties: { title: string } } }>;
					};
				}) => {
					const req = requestBody.requests[0].addSheet.properties.title;
					existingTabs.add(req);
				},
			),
			values: {
				update: vi.fn(
					async ({
						range,
						requestBody,
					}: {
						range: string;
						requestBody: { values: string[][] };
					}) => {
						const tab = range.split("!")[0];
						addedTabs.push({ title: tab, headers: requestBody.values[0] });
					},
				),
			},
		},
	}),
}));

async function run() {
	vi.resetModules();
	await import("./init-sheet");
}

describe("init-sheet definitions", () => {
	beforeEach(() => {
		addedTabs.length = 0;
		existingTabs.clear();
	});

	it("keluarga headers match what createKeluarga writes", async () => {
		await run();
		const keluarga = addedTabs.find((t) => t.title === "keluarga");
		expect(keluarga).toBeDefined();
		for (const col of ["id_keluarga", "no_kk", "diperbarui_pada", "is_aktif"]) {
			expect(keluarga?.headers).toContain(col);
		}
	});

	it("warga headers include all §6.2 fields incl. Flow D lifecycle", async () => {
		await run();
		const warga = addedTabs.find((t) => t.title === "warga");
		expect(warga?.headers).toEqual(
			expect.arrayContaining([
				"id_warga",
				"id_keluarga",
				"nik",
				"pendidikan_terakhir",
				"golongan_darah",
				"kewarganegaraan",
				"no_paspor",
				"status_tinggal",
				"tanggal_status_tinggal",
				"keterangan_status",
				"diperbarui_pada",
			]),
		);
	});

	it("users tab has role column for auth", async () => {
		await run();
		const users = addedTabs.find((t) => t.title === "users");
		expect(users?.headers).toEqual(
			expect.arrayContaining(["email", "role", "id_keluarga_terkait"]),
		);
	});
});
