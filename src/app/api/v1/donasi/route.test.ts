import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * REGRESI (21 Sep, laporan Udi): `GET /api/v1/donasi` membalas
 * 422 RT_HARUS_DIPILIH untuk superadmin di mode "Semua RT".
 *
 * Modul donasi satu-satunya yang tidak punya jalur agregat: route memakai
 * `withSessionTenant`, yang melempar AggregateModeError saat tenant aktif
 * `_all` (spreadsheetId kosong) — lalu dipetakan `balasErrorDonasi` ke 422.
 * /kas, /keluarga, /warga, /pengaduan, /surat semuanya sudah melayani mode itu.
 *
 * Test ini HARUS gagal pada kode sebelum perbaikan (422), dan lulus sesudahnya.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const sesiAktif = (email: string, role: string, idRt: string | null) => {
	sesi = { email, role, idRt, status: "aktif" };
};

let modeAggregate = false;

// Wilayah RW dibaca dari `process.env.NEXT_PUBLIC_RW` saat dipanggil
// (vitest.setup.ts memuat .env), jadi tes mengubah env-nya langsung.
afterEach(() => {});

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	pengurusEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
	// Cerminan `bolehKelolaDonasiEfektif` yang asli: pengurus RT saja.
	// `rw` TIDAK ikut — donasi RT privat per RT (Udi 2026-10-01).
	bolehKelolaDonasiEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
	// Kegiatan donasi MILIK RW (Udi 2026-10-01: "harus punya donasi sendiri").
	bolehKelolaDonasiRw: (role: string, status?: string) =>
		role === "rw" && (status === undefined || status === "aktif"),
	jangkauanSah: (role: string, idRt: string | null | undefined) =>
		role === "superadmin" || !!idRt,
	// Cerminan `jangkauanSahWilayah` asli: `rw` cakupannya dari env, jadi
	// `id_rt` kosong tetap sah (laporan Udi 1 Okt).
	jangkauanSahWilayah: (role: string, idRt: string | null | undefined) =>
		role === "rw" || role === "superadmin" || !!idRt,
}));

const donasiRt01 = {
	id_donasi: "D-01",
	id_rt: "01",
	judul: "Banjir RT 01",
	target: "1000000",
	status: "DIBUKA",
	tenggat: "",
	dibuat_pada: "2026-09-01T00:00:00.000Z",
};
const donasiRt02 = {
	id_donasi: "D-02",
	id_rt: "02",
	judul: "Banjir RT 02",
	target: "500000",
	status: "DIBUKA",
	tenggat: "",
	dibuat_pada: "2026-09-02T00:00:00.000Z",
};

const daftarSatuRt = vi.fn(async () => [
	{
		row: donasiRt01,
		terkumpul: 0,
		jumlahKontribusi: 0,
		persen: 0,
		bisaTerimaDonasi: true,
	},
]);
const daftarLintasRt = vi.fn(async () => [
	{
		row: { ...donasiRt01, _id_rt: "01" },
		terkumpul: 0,
		jumlahKontribusi: 0,
		persen: 0,
		bisaTerimaDonasi: true,
	},
	{
		row: { ...donasiRt02, _id_rt: "02" },
		terkumpul: 250000,
		jumlahKontribusi: 1,
		persen: 50,
		bisaTerimaDonasi: true,
	},
]);

// Donasi MILIK RW (tab global, kunci `rw:<kode>`): dipakai route saat peran rw.
const daftarDonasiRw = vi.fn(async () => [] as unknown[]);
const ambilDonasiRw = vi.fn(async () => null as unknown);
const buatDonasiRw = vi.fn(async () => ({ id_donasi: "D-RW" }));
const daftarKontribusiRw = vi.fn(async () => [] as unknown[]);

vi.mock("@/lib/services/donasi-rw", () => ({
	daftarDonasiRw,
	ambilDonasiRw,
	buatDonasiRw,
	daftarKontribusiRw,
}));

vi.mock("@/lib/services/donasi-tulis", async () => {
	const actual = await vi.importActual<
		typeof import("@/lib/services/donasi-tulis")
	>("@/lib/services/donasi-tulis");
	return {
		...actual,
		listDonasi: daftarSatuRt,
		listDonasiLintasRt: daftarLintasRt,
		getDonasi: vi.fn(async (id: string) =>
			id === "D-01"
				? {
						row: donasiRt01,
						terkumpul: 0,
						jumlahKontribusi: 0,
						persen: 0,
						bisaTerimaDonasi: true,
					}
				: null,
		),
		getDonasiLintasRt: vi.fn(async (id: string) =>
			id === "D-02"
				? {
						row: { ...donasiRt02, _id_rt: "02" },
						terkumpul: 250000,
						jumlahKontribusi: 1,
						persen: 50,
						bisaTerimaDonasi: true,
					}
				: null,
		),
		listKontribusi: vi.fn(async () => []),
		buatDonasi: vi.fn(async (input: { judul: string }, idRt: string) => ({
			id_donasi: "D-BARU",
			id_rt: idRt,
			judul: input.judul,
		})),
	};
});

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

// withViewTenant menirukan kontrak asli: pengurus ber-id_rt → singleFn;
// superadmin mode "Semua RT" → aggregateFn (kalau ada).
//
// withSessionTenant pada mode "Semua RT" WAJIB melempar AggregateModeError
// KELAS ASLI — route menangkapnya dengan `instanceof`, jadi kelas tiruan akan
// lolos jadi 500 dan membuat test berbohong.
vi.mock("@/lib/tenant/resolve", async () => {
	const { AggregateModeError } = await vi.importActual<
		typeof import("@/lib/tenant/active")
	>("@/lib/tenant/active");
	return {
		withViewTenant: async (
			_req: Request,
			singleFn: () => Promise<unknown>,
			aggregateFn?: () => Promise<unknown>,
		) =>
			(modeAggregate && sesi?.role === "superadmin") ||
			(sesi?.role === "rw" && aggregateFn)
				? (aggregateFn as () => Promise<unknown>)()
				: singleFn(),
		withSessionTenant: async (
			_req: Request | (() => Promise<unknown>),
			fn?: () => Promise<unknown>,
		) => {
			if (modeAggregate && sesi?.role === "superadmin") {
				throw new AggregateModeError(
					"Mode Semua RT tidak punya spreadsheet tunggal.",
				);
			}
			return fn ? fn() : (_req as () => Promise<unknown>)();
		},
	};
});

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordPerRt: async (tab: string, _c: string, id: string) =>
		tab === "donasi" && id === "D-02"
			? {
					tenant: { idRt: "02", namaRt: "RT 02", spreadsheetId: "SH02" },
					row: donasiRt02,
				}
			: null,
}));

const wilayahRw03 = [
	{
		idRt: "01",
		namaRt: "RT 01",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SH01",
	},
	{
		idRt: "02",
		namaRt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SH02",
	},
];
// Tiruan `cakupanWarga`: wilayah penuh, ATAU dipersempit slug `?rt=`.
const cakupanWargaRw = vi.fn(
	async (_role: string, _rwAkun: string, slug = "") =>
		!slug || slug === "_all" || slug === "_rw"
			? wilayahRw03
			: wilayahRw03.filter((t) => t.idRt === slug),
);

vi.mock("@/lib/tenant/rw", async () => {
	const actual =
		await vi.importActual<typeof import("@/lib/tenant/rw")>("@/lib/tenant/rw");
	return {
		...actual,
		cakupanWarga: cakupanWargaRw,
		rwAkunSesi: () => "03",
	};
});

const tenantAktif = vi.fn(async () => wilayahRw03[0]);
vi.mock("@/lib/tenant/active", async () => {
	const actual = await vi.importActual<typeof import("@/lib/tenant/active")>(
		"@/lib/tenant/active",
	);
	return { ...actual, activeTenant: tenantAktif };
});

const { GET, POST } = await import("@/app/api/v1/donasi/route");
const { PATCH } = await import("@/app/api/v1/donasi/[id]/route");

const get = (url = "https://x.test/api/v1/donasi") => new Request(url);
const patch = (id: string, body: unknown) =>
	[
		new Request(`https://x.test/api/v1/donasi/${id}`, {
			method: "PATCH",
			body: JSON.stringify(body),
		}),
		{ params: Promise.resolve({ id }) },
	] as const;

describe("GET /api/v1/donasi — mode Semua RT (REGRESI 422)", () => {
	it("superadmin mode Semua RT → 200 daftar gabungan, BUKAN 422", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.error).toBeNull();
		expect(
			body.data.map((d: { row: { id_donasi: string } }) => d.row.id_donasi),
		).toEqual(["D-01", "D-02"]);
		expect(daftarLintasRt).toHaveBeenCalled();
	});

	it("superadmin pilih RT spesifik (?rt=01) → 200, hanya RT itu", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = false;
		const res = await GET(get("https://x.test/api/v1/donasi?rt=01"));
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data).toHaveLength(1);
	});

	it("superadmin mode Semua RT + ?id= → 200 kegiatan RT mana pun", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await GET(get("https://x.test/api/v1/donasi?id=D-02"));
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data.row.id_rt).toBe("02");
	});

	it("?id= tak dikenal di mode Semua RT → 404 NOT_FOUND, bukan 422", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await GET(get("https://x.test/api/v1/donasi?id=D-TIDAK-ADA"));
		const body = await res.json();
		expect(res.status).toBe(404);
		expect(body.error.code).toBe("NOT_FOUND");
	});
});

describe("GET /api/v1/donasi — jalur satu RT tak berubah", () => {
	it("pengurus ber-id_rt → 200, RT sendiri", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		const res = await GET(get());
		expect(res.status).toBe(200);
		expect(daftarSatuRt).toHaveBeenCalled();
	});

	it("tanpa sesi → 401", async () => {
		sesi = null;
		const res = await GET(get());
		expect(res.status).toBe(401);
	});

	it("akun pending → 403", async () => {
		sesi = { email: "k@x.test", role: "ketua", idRt: "01", status: "pending" };
		const res = await GET(get());
		expect(res.status).toBe(403);
	});

	it("pengurus TANPA id_rt → 403 RT_BELUM_DIPILIH (bukan lihat semua)", async () => {
		sesiAktif("k@x.test", "ketua", null);
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(403);
		expect(body.error.code).toBe("RT_BELUM_DIPILIH");
	});
});

describe("PATCH /api/v1/donasi/[id] — mode Semua RT", () => {
	it("superadmin mode Semua RT: tenant dari RECORD, bukan 422", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await PATCH(
			...patch("D-02", { judul: "Banjir RT 02 (revisi)" }),
		);
		const body = await res.json();
		expect(res.status).not.toBe(422);
		expect(body.error?.code).not.toBe("RT_HARUS_DIPILIH");
	});

	it("superadmin mode Semua RT: id tak dikenal → 404, bukan 422", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await PATCH(
			...patch("D-TIDAK-ADA", { judul: "Apa saja yang penting panjang" }),
		);
		const body = await res.json();
		expect(res.status).toBe(404);
		expect(body.error.code).toBe("NOT_FOUND");
	});
});

describe("POST /api/v1/donasi — menulis tetap butuh RT spesifik", () => {
	it("superadmin mode Semua RT → 422 RT_HARUS_DIPILIH (tak ada RT tujuan)", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await POST(
			new Request("https://x.test/api/v1/donasi", {
				method: "POST",
				body: JSON.stringify({
					judul: "Donasi baru",
					target: 100000,
					tenggat: "2026-12-31",
					// Wajib sejak 2026-09-24 (dipisah dua field 2026-09-25); tanpa
					// ini yang gagal jadi validasi tujuan, bukan pagar RT yang
					// dimaksud tes ini.
					bank_tujuan: "BCA",
					nomor_tujuan: "1234567890",
				}),
			}),
		);
		const body = await res.json();
		expect(res.status).toBe(422);
		expect(body.error.code).toBe("RT_HARUS_DIPILIH");
	});
});

describe("akun rw — donasi MILIK RW sendiri (Udi 1 Okt: 'harus punya donasi sendiri')", () => {
	const donasiRw = {
		row: { ...donasiRt01, id_donasi: "D-RW", id_rt: "rw:01" },
		terkumpul: 0,
		jumlahKontribusi: 0,
		persen: 0,
		bisaTerimaDonasi: true,
	};

	it("wilayah terisi → membaca tab donasi RW dengan kunci rw:<kode>", async () => {
		sesiAktif("contoh.rw@uji.local", "rw", null);
		daftarDonasiRw.mockResolvedValue([donasiRw] as never);
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data).toHaveLength(1);
		expect(daftarDonasiRw).toHaveBeenCalledWith("03");
	});

	it("rw tak pernah membaca sheet RT: agregat wilayah tetap tak disentuh", async () => {
		sesiAktif("contoh.rw@uji.local", "rw", null);
		daftarDonasiRw.mockResolvedValue([donasiRw] as never);
		daftarLintasRt.mockClear();
		await GET(get("https://x.test/api/v1/donasi?rt=01"));
		expect(daftarLintasRt).not.toHaveBeenCalled();
		expect(daftarDonasiRw).toHaveBeenCalledWith("03");
	});

	it("?id= milik RW → 200 dan kontribusinya dibaca dari tab RW", async () => {
		sesiAktif("contoh.rw@uji.local", "rw", null);
		ambilDonasiRw.mockResolvedValue(donasiRw as never);
		daftarKontribusiRw.mockResolvedValue([] as never);
		const res = await GET(get("https://x.test/api/v1/donasi?id=D-RW"));
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(ambilDonasiRw).toHaveBeenCalledWith("D-RW", "03");
		expect(daftarKontribusiRw).toHaveBeenCalledWith("D-RW", "03");
		expect(body.data.row.id_rt).toBe("rw:01");
	});

	it("?id= donasi RT → 404: keberadaannya tak bocor ke RW", async () => {
		sesiAktif("contoh.rw@uji.local", "rw", null);
		ambilDonasiRw.mockResolvedValue(null);
		const res = await GET(get("https://x.test/api/v1/donasi?id=D-01"));
		expect(res.status).toBe(404);
	});

	it("POST rw dengan wilayah → menulis via buatDonasiRw(kode), bukan tenant RT", async () => {
		sesiAktif("contoh.rw@uji.local", "rw", null);
		buatDonasiRw.mockResolvedValue({ id_donasi: "D-RW" } as never);
		const res = await POST(
			new Request("https://x.test/api/v1/donasi", {
				method: "POST",
				body: JSON.stringify({
					judul: "Kerja bakti RW",
					target: 200000,
					tenggat: "2026-12-31",
					bank_tujuan: "BCA",
					nomor_tujuan: "1234567890",
				}),
			}),
		);
		expect(res.status).toBe(201);
		expect(buatDonasiRw).toHaveBeenCalledWith(
			expect.objectContaining({ judul: "Kerja bakti RW" }),
			"contoh.rw@uji.local",
			"03",
		);
	});
});
