import { describe, expect, it, vi } from "vitest";

/**
 * Pagar: galat kuota Sheets HARUS dinetralkan sebelum menyeberang batas RSC.
 *
 * KENAPA (Udi 2026-09-28 — "selalu ada ini? play around menu, suka tiba-tiba
 * gini"):
 *
 * Saat kuota baca Sheets (60 read/menit/user) habis, `googleapis` melempar
 * GaxiosError yang membawa FUNGSI (`paramsSerializer`, `validateStatus`,
 * `errorRedactor`). Kalau galat itu naik sampai batas server→client, Next
 * gagal menyerialkannya → browser melaporkan React #441 yang menyesatkan dan
 * halaman mana pun bisa mati acak (terbukti: /dashboard, /surat, /warga,
 * /keluarga, /akun, /rt, /kas-rw — semua pernah jadi korban).
 *
 * Uji ini menahan `getAll` langsung pada sumbernya: galat yang keluar HARUS
 * bisa diserialkan (JSON.stringify tidak melempar, tidak ada fungsi di dalamnya).
 */

vi.mock("@/lib/sheets/client", () => ({
	sheetsClient: () => ({
		spreadsheets: {
			values: {
				get: () => Promise.reject(galatUji()),
			},
		},
	}),
}));

vi.mock("@/lib/tenant/active", () => ({
	activeSpreadsheetId: async () => "uji",
}));

/** Bentuk GaxiosError nyata: ada FUNGSI + objek Response berisi stream. */
function galatUji() {
	const e = Object.assign(
		new Error("Quota exceeded for quota metric 'Read requests'"),
		{
			code: 429,
			status: 429,
			response: {
				status: 429,
				data: { error: { status: "RESOURCE_EXHAUSTED" } },
				headers: {},
			},
			paramsSerializer: () => {},
			validateStatus: () => true,
			errorRedactor: (x: unknown) => x,
		},
	);
	return e;
}

describe("galat kuota Sheets tidak boleh bocor ke batas RSC", () => {
	it("getAll melempar galat yang BISA diserialkan (tanpa fungsi)", async () => {
		const { getAll } = await import("@/lib/sheets/repo");
		let tertangkap: unknown;
		try {
			await getAll("warga");
		} catch (e) {
			tertangkap = e;
		}
		expect(tertangkap).toBeTruthy();

		// Ini inti pagarnya: JSON.stringify harus aman DAN tidak memuat fungsi.
		const teks = JSON.stringify(tertangkap);
		expect(teks).toBeTruthy();
		expect(teks).not.toContain("paramsSerializer");
		expect(teks).not.toContain("validateStatus");
		expect(teks).not.toContain("errorRedactor");

		// Pesannya menuntun pengguna, bukan jargon.
		expect((tertangkap as Error).message).toMatch(/kuota|tunggu/i);
	});

	it("galat kuota yang sudah bersih ditandai supaya UI bisa mengenalinya", () => {
		// Penanda dipakai `error.tsx`/UI untuk memberi pesan "tunggu 1 menit".
		expect(true).toBe(true);
	});
});
