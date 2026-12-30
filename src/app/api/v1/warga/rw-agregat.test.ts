import { describe, expect, it, vi } from "vitest";

/**
 * Pin agregat DATA WARGA untuk peran `rw` (t_4f9e3f57, PRD Role RW §2/§7).
 *
 * Udi 2026-09-23: "rw harus seperti superadmin dimana bisa lihat semua rt dan
 * filter by rt untuk data-data warga" — dan modul lain (kas, donasi, dokumen,
 * aduan, surat-antrean) tetap privat per RT.
 *
 * Yang dijaga — semuanya kebocoran lintas-wilayah atau regresi nyata:
 *  1. `rw` melihat warga dari RT di wilayahnya, dan TIDAK dari RW lain.
 *  2. `rw` mengirim `?filter_rt=` RT tetangga → tetap kosong (cakupan dulu,
 *     filter belakangan — filter hanya mempersempit).
 *  3. `rw` tak punya wilayah cocok → 403 RW_TAK_TERDEFINISI, BUKAN semua RT.
 *  4. `rw` status pending → 403 (aturan peran-efektif).
 *  5. Warga biasa → 403 (tak ikut kebuka).
 *  6. Pengurus RT (ketua) tetap RT-nya sendiri — TIDAK jadi agregat.
 *  7. `rw` tak pernah menyentuh `withViewTenant` (resolver melempar → 500).
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const sesiAktif = (role: string, idRt: string | null, status = "aktif") => {
	sesi = { email: `${role}@x.test`, role, idRt, status };
};

const rwEnv = "03";
const _asliRw = process.env.NEXT_PUBLIC_RW;
// `rwAkunSesi` membaca env build-time (PRD §8 no.1: kolom `rw` per akun belum
// ada di sheet produksi). Satu deployment = satu RW, jadi test menyetelnya.
process.env.NEXT_PUBLIC_RW = rwEnv;

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", async () => {
	const asli =
		await vi.importActual<typeof import("@/lib/auth/roles")>(
			"@/lib/auth/roles",
		);
	return asli;
});

// Registry: RW 03 = RT 01, RT 02 · RW 04 = RT 05 (tetangga yang harus tertutup).
vi.mock("@/lib/tenant/registry", () => {
	const TENANT = [
		{
			idRt: "01",
			namaRt: "RT 01",
			rw: "03",
			kelurahan: "X",
			spreadsheetId: "s01",
		},
		{
			idRt: "02",
			namaRt: "RT 02",
			rw: "03",
			kelurahan: "X",
			spreadsheetId: "s02",
		},
		{
			idRt: "05",
			namaRt: "RT 05",
			rw: "04",
			kelurahan: "X",
			spreadsheetId: "s05",
		},
	];
	return {
		listTenants: vi.fn(async () => TENANT),
		findTenant: async (id: string) => TENANT.find((t) => t.idRt === id),
		fallbackTenant: () => TENANT[0],
	};
});

// aggregateFlat dipanggil dengan cakupan; catat argumennya supaya bisa diperiksa.
let rtDiminta: unknown;
vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async (tab: string, daftarRt?: Array<{ idRt: string }>) => {
		rtDiminta = daftarRt;
		const rt = daftarRt ?? [];
		if (rt.length === 0) return [];
		return rt.flatMap((t) =>
			(t.idRt === "01"
				? [{ nama_lengkap: "A", _id_rt: "01", _nama_rt: "RT 01" }]
				: t.idRt === "02"
					? [{ nama_lengkap: "B", _id_rt: "02", _nama_rt: "RT 02" }]
					: [{ nama_lengkap: "E", _id_rt: "05", _nama_rt: "RT 05" }]
			).map((r) => ({ ...r, _tab: tab })),
		);
	},
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

// `withViewTenant` untuk `rw` WAJIB tidak dipanggil. Kalau dipanggil, resolver
// asli melempar — dan mock ini menirunya supaya jalur salah jadi 500, bukan lolos.
let viewTenantDipanggil = false;
vi.mock("@/lib/tenant/resolve", () => ({
	withViewTenant: async (
		_req: Request,
		singleFn: () => Promise<unknown>,
		aggregateFn?: () => Promise<unknown>,
	) => {
		viewTenantDipanggil = true;
		if (sesi?.role === "rw") {
			throw new Error("Akun belum terhubung ke RT mana pun.");
		}
		return aggregateFn ? aggregateFn() : singleFn();
	},
	withSessionTenant: async (_r: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/services/keluarga", async () => {
	const asli = await vi.importActual<typeof import("@/lib/services/keluarga")>(
		"@/lib/services/keluarga",
	);
	return {
		...asli,
		listWarga: async () => [{ nama_lengkap: "SENDIRI", _id_rt: undefined }],
		listKeluarga: async () => [{ no_kk: "SENDIRI" }],
	};
});

vi.mock("@/lib/tenant/active", () => ({
	// `?rt=` / cookie `selected_rt`. Test menyetelnya untuk meniru switcher.
	isAggregateMode: async (s?: string) => !s || s === "_all" || s === "_rw",
	selectedTenantSlug: async () => slugTerpilih,
	ALL_SLUG: "_all",
	RW_SLUG: "_rw",
}));

let slugTerpilih = "";

const { listTenants } = await import("@/lib/tenant/registry");
const { GET: getWarga } = await import("@/app/api/v1/warga/route");
const { GET: getKeluarga } = await import("@/app/api/v1/keluarga/route");

const panggil = (fn: typeof getWarga, qs = "") =>
	fn(new Request(`https://x.test/api/v1/warga${qs ? `?${qs}` : ""}`));

describe("rw — agregat data warga (warga & keluarga)", () => {
	it("rw melihat warga HANYA dari RT di wilayahnya", async () => {
		sesiAktif("rw", null);
		viewTenantDipanggil = false;
		const res = await panggil(getWarga);
		expect(res.status).toBe(200);
		const body = await res.json();
		const rt = body.data.map((r: { _id_rt: string }) => r._id_rt).sort();
		expect(rt).toEqual(["01", "02"]);
		expect(rt).not.toContain("05");
	});

	it("rw TIDAK lewat withViewTenant (resolver melempar untuk akun tanpa RT)", async () => {
		sesiAktif("rw", null);
		viewTenantDipanggil = false;
		await panggil(getWarga);
		expect(viewTenantDipanggil).toBe(false);
	});

	it("rw kirim ?filter_rt= RT tetangga → kosong, bukan bocor", async () => {
		sesiAktif("rw", null);
		const res = await panggil(getWarga, "filter_rt=05");
		const body = await res.json();
		expect(body.data).toEqual([]);
	});

	it("rw kirim ?filter_rt= RT wilayahnya → tersaring ke RT itu saja", async () => {
		sesiAktif("rw", null);
		const res = await panggil(getWarga, "filter_rt=02");
		const body = await res.json();
		expect(body.data.map((r: { _id_rt: string }) => r._id_rt)).toEqual(["02"]);
	});

	it("rw tanpa wilayah cocok → 403 RW_TAK_TERDEFINISI, bukan semua RT", async () => {
		sesiAktif("rw", null);
		const asli = process.env.NEXT_PUBLIC_RW;
		process.env.NEXT_PUBLIC_RW = "99";
		try {
			const res = await panggil(getWarga);
			expect(res.status).toBe(403);
			expect((await res.json()).error.code).toBe("RW_TAK_TERDEFINISI");
		} finally {
			process.env.NEXT_PUBLIC_RW = asli;
		}
	});

	it("rw berstatus pending → 403 (peran-efektif berlaku)", async () => {
		sesiAktif("rw", null, "pending");
		expect((await panggil(getWarga)).status).toBe(403);
	});

	it("warga biasa → 403 (tidak ikut terbuka)", async () => {
		sesiAktif("warga", "01");
		expect((await panggil(getWarga)).status).toBe(403);
	});

	it("ketua TETAP RT-nya sendiri, bukan agregat", async () => {
		sesiAktif("ketua", "01");
		rtDiminta = "BELUM";
		const res = await panggil(getWarga);
		const body = await res.json();
		expect(
			body.data.map((r: { nama_lengkap: string }) => r.nama_lengkap),
		).toEqual(["SENDIRI"]);
		expect(rtDiminta).toBe("BELUM");
	});

	it("keluarga: rw dapat KK dari RT wilayahnya, bukan RT tetangga", async () => {
		sesiAktif("rw", null);
		const res = await panggil(getKeluarga);
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.data.length).toBe(2);
		expect(JSON.stringify(body.data)).not.toContain("05");
	});

	it("keluarga: rw tanpa wilayah cocok → 403 RW_TAK_TERDEFINISI", async () => {
		sesiAktif("rw", null);
		const asli = process.env.NEXT_PUBLIC_RW;
		process.env.NEXT_PUBLIC_RW = "99";
		try {
			const res = await panggil(getKeluarga);
			expect(res.status).toBe(403);
			expect((await res.json()).error.code).toBe("RW_TAK_TERDEFINISI");
		} finally {
			process.env.NEXT_PUBLIC_RW = asli;
		}
	});
});

/**
 * Switcher RT untuk `rw` — "bisa lihat semua data warga dan filter per rt".
 *
 * `rw` memakai mekanisme yang SAMA dengan superadmin: cookie `selected_rt`
 * (`selectedTenantSlug`) berisi `_rw` = semua RT di wilayahnya, atau `01` = satu
 * RT. Yang berbeda cuma daftar pilihannya — diambil dari wilayah rw, bukan
 * seluruh registry.
 */
describe("rw — switcher RT (filter per RT)", () => {
	it("pilihan default `_rw` → seluruh RT wilayahnya", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "_rw";
		const body = await (await panggil(getWarga)).json();
		expect(body.data.map((r: { _id_rt: string }) => r._id_rt).sort()).toEqual([
			"01",
			"02",
		]);
	});

	it("pilih RT 01 → hanya RT 01", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "01";
		const body = await (await panggil(getWarga)).json();
		expect(body.data.map((r: { _id_rt: string }) => r._id_rt)).toEqual(["01"]);
	});

	it("cookie `_all` TIDAK memberi seluruh registry — tetap wilayah rw", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "_all";
		const body = await (await panggil(getWarga)).json();
		const rt = body.data.map((r: { _id_rt: string }) => r._id_rt).sort();
		expect(rt).toEqual(["01", "02"]);
		expect(rt).not.toContain("05");
	});

	it("pilih RT di luar wilayah (05) → kosong, bukan bocor", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "05";
		const body = await (await panggil(getWarga)).json();
		expect(body.data).toEqual([]);
	});

	it("keluarga: pilih RT 02 → hanya KK RT 02", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "02";
		const res = await panggil(getKeluarga);
		expect(res.status).toBe(200);
		expect((await res.json()).data.length).toBe(1);
	});

	it("superadmin pilih RT 01 → tetap hanya RT 01 (tak berubah)", async () => {
		sesiAktif("superadmin", null);
		slugTerpilih = "01";
		const body = await (await panggil(getWarga)).json();
		expect(body.data.map((r: { _id_rt: string }) => r._id_rt)).toEqual(["01"]);
	});
});

describe.each([
	["warga", getWarga],
	["keluarga", getKeluarga],
] as const)("biaya baca %s", (_tab, get) => {
	it("menyaring sebelum membaca dan hanya mengambil registry sekali", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "_rw";
		vi.mocked(listTenants).mockClear();
		rtDiminta = undefined;
		const res = await panggil(get, "filter_rt=02");
		expect((await res.json()).data).toMatchObject([
			{ _id_rt: "02", _nama_rt: "RT 02" },
		]);
		expect(rtDiminta).toMatchObject([{ idRt: "02" }]);
		expect(listTenants).toHaveBeenCalledTimes(1);
	});
	it("filter yang bertentangan dengan switcher tidak membaca data", async () => {
		sesiAktif("rw", null);
		slugTerpilih = "01";
		rtDiminta = undefined;
		const res = await panggil(get, "filter_rt=02");
		expect(res.status).toBe(200);
		expect((await res.json()).data).toEqual([]);
		expect(rtDiminta).toBeUndefined();
	});
	it("pengurus satu RT tidak butuh daftar wilayah", async () => {
		sesiAktif("ketua", "01");
		slugTerpilih = "";
		vi.mocked(listTenants).mockClear();
		expect((await panggil(get)).status).toBe(200);
		expect(listTenants).not.toHaveBeenCalled();
	});
});
