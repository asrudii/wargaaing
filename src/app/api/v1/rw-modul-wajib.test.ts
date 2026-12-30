import { describe, expect, it, vi } from "vitest";

/**
 * PRD Role RW baris 211 & 214: modul yang WAJIB `rw`-aware, "disapu satu per
 * satu": dashboard, kas, keluarga, warga, surat, pengaduan.
 *
 * Regresi yang dikunci di sini: `rw` ditolak 403 oleh `pengurusEfektif`
 * (karena `rw` BUKAN pengurus RT, PRD §4 — betul) padahal PRD §5 bilang `rw`
 * boleh MELIHAT modul-modul itu disaring ke wilayahnya. Yang benar:
 * `bolehLihatDataWarga` (punya cabang khusus `rw`).
 *
 * Ditemukan dari produksi: /surat 500 sebagai superadmin, dan `rw` menerima
 * "Akun kamu belum disetujui pengurus RT." padahal wilayahnya sah.
 */

const registry = [
	{
		idRt: "01",
		namaRt: "RT 01",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_01",
	},
	{
		idRt: "02",
		namaRt: "RT 02",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_02",
	},
	{
		idRt: "05",
		namaRt: "RT 05",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_05",
	},
];

vi.mock("@/lib/config", async () => {
	const a =
		await vi.importActual<typeof import("@/lib/config")>("@/lib/config");
	return {
		...a,
		env: {
			...a.env,
			spreadsheetId: () => "SHEET_ENV",
			superadminEmails: () => [],
			bootstrapEmail: () => "",
		},
	};
});

vi.mock("@/lib/tenant/registry", async () => {
	const a = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...a,
		listTenants: async () => registry,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
	};
});

let sesi: { idRt: string | null; role: string; status?: string } = {
	idRt: "01",
	role: "rw",
};
vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: { status: "aktif", ...sesi } } : null),
}));

vi.mock("next/headers", () => ({
	headers: async () => new Headers({ cookie: "selected_rt=_rw" }),
	cookies: async () => ({ get: () => ({ value: "_rw" }) }),
}));

// Data layanan di-mock kosong: kita menguji GERBANG & JALUR, bukan isi data.
// aggregateFlat membaca `getAll` dari lapisan sheets — mock di situ supaya
// tidak menyentuh kredensial Google sama sekali.
vi.mock("@/lib/sheets/repo", async () => {
	const a =
		await vi.importActual<typeof import("@/lib/sheets/repo")>(
			"@/lib/sheets/repo",
		);
	return {
		...a,
		getAll: async () => [],
		getAllOpsional: async () => [],
	};
});
vi.mock("@/lib/services/surat", () => ({ listSurat: async () => [] }));
vi.mock("@/lib/services/pengaduan", () => ({ listPengaduan: async () => [] }));
vi.mock("@/lib/services/dashboard", () => ({
	ringkasan: async () => ({
		totalKk: 0,
		totalWarga: 0,
		lakiLaki: 0,
		perempuan: 0,
		usia: { balita: 0, anak: 0, dewasa: 0, lansia: 0 },
		menungguVerifikasi: 0,
		belumDiperbarui: 0,
	}),
}));

describe("PRD §14 — rw boleh lihat modul wajib (tidak 403)", () => {
	it("rw bisa GET /api/v1/surat (dulu 403 'belum disetujui pengurus RT')", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		const { GET } = await import("@/app/api/v1/surat/route");
		const res = await GET(new Request("http://x/api/v1/surat"));
		expect(res.status).toBe(200);
	});

	it("rw bisa GET /api/v1/pengaduan", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		const { GET } = await import("@/app/api/v1/pengaduan/route");
		const res = await GET(new Request("http://x/api/v1/pengaduan"));
		expect(res.status).toBe(200);
	});

	it("rw bisa GET /api/v1/dashboard/ringkasan", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: null, role: "rw" };
		const { GET } = await import("@/app/api/v1/dashboard/ringkasan/route");
		const res = await GET(new Request("http://x/api/v1/dashboard/ringkasan"));
		expect(res.status).toBe(200);
	});

	it("rw nonaktif tetap DITOLAK (PRD §9: aturan peran-efektif berlaku utuh)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw", status: "nonaktif" };
		const { GET } = await import("@/app/api/v1/surat/route");
		const res = await GET(new Request("http://x/api/v1/surat"));
		expect(res.status).toBe(403);
	});

	it("warga biasa tetap DITOLAK dari /surat", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "warga" };
		const { GET } = await import("@/app/api/v1/surat/route");
		const res = await GET(new Request("http://x/api/v1/surat"));
		expect(res.status).toBe(403);
	});
});
