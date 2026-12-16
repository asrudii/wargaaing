import { describe, expect, it, vi } from "vitest";

/**
 * "Harus per RT" — keputusan Udi 13 Sep 2026: warga hanya boleh melihat buku
 * kas RT-nya sendiri, tak ada jalan melihat RT tetangga.
 *
 * Lubang yang ditutup di sini: `activeTenant()` membaca cookie `selected_rt`
 * untuk superadmin. Kalau URUTANNYA salah (cookie diperiksa sebelum sesi),
 * warga bisa menulis `selected_rt=rt06` dan membaca buku RT 06. Test ini
 * mengunci urutannya: sesi MENANG atas cookie, selalu.
 *
 * Ini bukan teori — `resolve.ts` memang memakai cookie untuk superadmin, dan
 * satu penukaran urutan `if` sudah cukup untuk membuka seluruh buku RT lain.
 */

const registry = [
	{
		idRt: "rt05",
		namaRt: "RT 05",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT05",
	},
	{
		idRt: "rt06",
		namaRt: "RT 06",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT06",
	},
];

vi.mock("@/lib/config", () => ({
	env: {
		spreadsheetId: () => "SHEET_ENV",
		serviceAccountEmail: () => "sa@example.com",
		privateKey: () => "key",
		aiBaseUrl: () => null,
		aiApiKey: () => null,
		aiVisionModel: () => "tabi",
		baseUrl: () => "http://localhost:3000",
	},
}));

vi.mock("@/lib/tenant/registry", async () => {
	const actual = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...actual,
		listTenants: async () => registry,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
		fallbackTenant: () => ({
			idRt: "default",
			namaRt: "",
			rw: "",
			kelurahan: "",
			spreadsheetId: "SHEET_ENV",
		}),
	};
});

// Sesi: role + RT pemilik akun.
let sesi: { idRt: string | null; role: string } | null = null;
vi.mock("@/lib/auth", () => ({
	auth: async () =>
		sesi ? { user: { idRt: sesi.idRt, role: sesi.role } } : null,
}));

// Cookie `selected_rt` — yang ditulis switcher RT superadmin.
let cookieRt = "";
vi.mock("next/headers", () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === "selected_rt" && cookieRt ? { value: cookieRt } : undefined,
	}),
}));

const { activeSpreadsheetId, AGGREGATE_TENANT } = await import(
	"@/lib/tenant/active"
);
const { resolveSessionTenant, withViewTenant } = await import(
	"@/lib/tenant/resolve"
);

describe("warga terkunci ke RT sendiri — cookie tak bisa membajak", () => {
	it("cookie selected_rt=rt06 TIDAK menggeser warga RT 05", async () => {
		sesi = { idRt: "rt05", role: "warga" };
		cookieRt = "rt06"; // ← percobaan baca buku RT tetangga
		expect(await activeSpreadsheetId()).toBe("SHEET_RT05");
	});

	it("cookie selected_rt=_all TIDAK memberi warga mode Semua RT", async () => {
		sesi = { idRt: "rt05", role: "sekretaris" };
		cookieRt = "_all";
		expect(await activeSpreadsheetId()).toBe("SHEET_RT05");
	});

	it("cookie RT ngawur pun tak berpengaruh bagi warga ber-id_rt", async () => {
		sesi = { idRt: "rt06", role: "ketua" };
		cookieRt = "rt-tidak-ada";
		expect(await activeSpreadsheetId()).toBe("SHEET_RT06");
	});

	it("superadmin TANPA id_rt tetap boleh pindah RT lewat cookie", async () => {
		// Kebalikannya harus tetap benar: superadmin memang pengguna switcher.
		sesi = { idRt: null, role: "superadmin" };
		cookieRt = "rt06";
		expect(await activeSpreadsheetId()).toBe("SHEET_RT06");
	});

	it("superadmin tanpa cookie → mode Semua RT", async () => {
		sesi = { idRt: null, role: "superadmin" };
		cookieRt = "";
		await expect(activeSpreadsheetId()).rejects.toThrow(/Semua RT/);
	});
});

/**
 * PRD Role RW §6 — "id_rt kosong" BUKAN penanda pengelola aplikasi.
 *
 * Tiga resolver (`resolveSessionTenant`, `activeTenant`, `withViewTenant`)
 * dulu menyimpulkan "tanpa id_rt = superadmin". Kesimpulan itu benar hanya
 * selama superadmin satu-satunya peran tanpa RT. `rw` juga tak punya id_rt:
 * dengan pemeriksaan lama ia mendapat jalur agregat — SELURUH registry, tanpa
 * penyaring `rw` (PRD §2) — dan `wilayahSesi` melabelinya "Semua RT".
 *
 * Fixture sengaja dua RT beda RW, jadi "semua RT" dan "wilayah RW" beda hasil.
 */
describe("rw tanpa id_rt tidak pernah masuk jalur agregat (PRD §6)", () => {
	it("withViewTenant TIDAK memanggil aggregateFn untuk rw", async () => {
		sesi = { idRt: null, role: "rw" };
		cookieRt = ""; // mode "Semua RT" kalau perannya salah dibaca
		let agregatDipanggil = false;
		// Fail-closed: `rw` jatuh ke singleFn, dan resolveSessionTenant
		// melempar — bukan mengembalikan daftar gabungan.
		await expect(
			withViewTenant(
				new Request("https://x.test/api/v1/warga"),
				async () => "single",
				async () => {
					agregatDipanggil = true;
					return "agregat";
				},
			),
		).rejects.toThrow(/belum terhubung/i);
		expect(agregatDipanggil).toBe(false);
	});

	it("withViewTenant tetap memanggil aggregateFn untuk superadmin", async () => {
		// Kebalikannya harus tetap benar — kalau tidak, fix ini merusak
		// "Semua RT" yang sudah bekerja.
		sesi = { idRt: null, role: "superadmin" };
		cookieRt = "";
		expect(
			await withViewTenant(
				new Request("https://x.test/api/v1/warga"),
				async () => "single",
				async () => "agregat",
			),
		).toBe("agregat");
	});

	it("activeTenant melempar untuk rw, tidak menyerahkan AGGREGATE_TENANT", async () => {
		sesi = { idRt: null, role: "rw" };
		cookieRt = "";
		await expect(activeSpreadsheetId()).rejects.toThrow(/Tenant belum/);
		expect(AGGREGATE_TENANT.idRt).toBe("_all");
	});

	// `rw` TANPA id_rt = pengurus wilayah lintas-RT (PRD Role RW §4), bukan
	// akun rusak. Dulu tes ini menuntutnya MELEMPAR — dan lemparan itu berubah
	// jadi HTTP 500 tanpa body di /api/v1/dashboard/ringkasan untuk akun
	// produksi contoh.rw@uji.local (role=rw, id_rt kosong). Tes yang menuntut
	// lemparan itu sebenarnya mengunci bug sebagai kontrak, jadi arahnya
	// dibalik: `rw` harus MENDAPAT tenant cakupan wilayah.
	it("rw tanpa id_rt dapat tenant cakupan wilayah (bukan lemparan)", async () => {
		sesi = { idRt: null, role: "rw" };
		cookieRt = "_all";
		const simpan = process.env.NEXT_PUBLIC_RW;
		process.env.NEXT_PUBLIC_RW = "02";
		try {
			const t = await resolveSessionTenant();
			expect(t.idRt).toBe("_rw");
			expect(t.spreadsheetId).toBe("");
		} finally {
			process.env.NEXT_PUBLIC_RW = simpan;
		}
	});

	it("rw tanpa id_rt & wilayah tak terdefinisi → lempar pesan jelas", async () => {
		sesi = { idRt: null, role: "rw" };
		cookieRt = "_all";
		// NEXT_PUBLIC_RW dikosongkan → wilayah tak terbatas = salah konfigurasi.
		const simpan = process.env.NEXT_PUBLIC_RW;
		process.env.NEXT_PUBLIC_RW = "";
		try {
			await expect(resolveSessionTenant()).rejects.toThrow(
				/belum terhubung ke wilayah/i,
			);
		} finally {
			process.env.NEXT_PUBLIC_RW = simpan;
		}
	});

	it("peran tak terbaca pun tidak masuk agregat (fail-closed)", async () => {
		sesi = { idRt: null, role: "warga" };
		cookieRt = "";
		await expect(resolveSessionTenant()).rejects.toThrow(/belum terhubung/i);
	});
});
