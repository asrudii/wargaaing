import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: PINDAH/MENINGGAL warga harus mengembalikan daftar warga TERBARU.
 *
 * `useWargaList` membaca `listWarga()` → `cached("warga", ...)`, snapshot
 * variabel module yang tiap instance serverless miliki sendiri. Route ini dulu
 * membalas `{ data: row }` tanpa daftar dan klien hanya invalidate — refetch
 * bisa mendarat di instance lain yang 60 detiknya belum dibuang, jadi warga
 * yang sudah dipindah/meninggal (is_aktif=FALSE) tetap tampil di daftar aktif
 * sampai halaman di-reload (laporan 12 Sep).
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	idKeluargaTerkait?: string | null;
} | null = null;

const AKTIF = [
	{ id_warga: "W01", nama_lengkap: "Masih Aktif", is_aktif: "TRUE" },
	{ id_warga: "W02", nama_lengkap: "Tetap", is_aktif: "TRUE" },
];
// Versi segar: W01 sudah tidak aktif → hilang dari daftar aktif.
const SEGAR = [{ id_warga: "W02", nama_lengkap: "Tetap", is_aktif: "TRUE" }];

const setStatusTinggalMock = vi.fn(async () => ({
	id_warga: "W01",
	status_tinggal: "Pindah",
}));
const listWargaFreshMock = vi.fn(async () => SEGAR);

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	isPengurus: (role: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role),
	// Sesi fixture test tidak selalu membawa `status`; anggap aktif supaya
	// kontrak yang diuji tetap kontrak lama. Semantik asli (status pending →
	// tanpa kewenangan) diuji di src/lib/auth/roles.test.ts.
	pengurusEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
}));

vi.mock("@/lib/services/keluarga", () => ({
	setStatusTinggal: setStatusTinggalMock,
	listWargaFresh: listWargaFreshMock,
	getWarga: async (id: string) => AKTIF.find((w) => w.id_warga === id) ?? null,
}));

vi.mock("@/lib/sheets/repo", async () => {
	const asli =
		await vi.importActual<typeof import("@/lib/sheets/repo")>(
			"@/lib/sheets/repo",
		);
	return {
		ConflictError: asli.ConflictError,
		NotFoundError: asli.NotFoundError,
	};
});

vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async () => AKTIF.map((w) => ({ ...w, _id_rt: "01" })),
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/tenant/registry", () => ({
	findTenant: async (id: string) => ({ idRt: id }),
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
	withViewTenant: async (
		_req: Request,
		fn: () => Promise<unknown>,
		_agg?: () => Promise<unknown>,
	) => fn(),
}));

const { POST } = await import("@/app/api/v1/warga/[id]/status-tinggal/route");

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (body: unknown) =>
	new Request("https://x.test/api/v1/warga/W01/status-tinggal", {
		method: "POST",
		headers: { "x-expected-version": "2026-09-12T00:00:00.000Z" },
		body: JSON.stringify(body),
	});

const BODY = { status_tinggal: "Pindah", tanggal_status_tinggal: "2026-09-01" };

describe("POST status-tinggal — balikin daftar terbaru", () => {
	it("pengurus: respons memuat row + daftar warga SEGAR", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		setStatusTinggalMock.mockClear();
		listWargaFreshMock.mockClear();

		const res = await POST(req(BODY), params("W01"));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.error).toBeNull();
		expect(body.data.row).toMatchObject({ id_warga: "W01" });
		expect(body.data.daftar).toEqual(SEGAR);
		expect(listWargaFreshMock).toHaveBeenCalled();
	});

	it("warga yang dipindah sudah tidak ada di daftar yang dikirim", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		const body = await (await POST(req(BODY), params("W01"))).json();

		expect(AKTIF.some((w) => w.id_warga === "W01")).toBe(true);
		expect(
			body.data.daftar.some((w: { id_warga: string }) => w.id_warga === "W01"),
		).toBe(false);
	});

	it("superadmin: daftar segar ikut dikirim", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		listWargaFreshMock.mockClear();

		const res = await POST(req(BODY), params("W01"));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.daftar).toEqual(SEGAR);
		expect(listWargaFreshMock).toHaveBeenCalled();
	});

	it("warga biasa → 403, tidak menulis", async () => {
		sesi = { email: "warga@x.test", role: "warga", idRt: "01" };
		setStatusTinggalMock.mockClear();
		const res = await POST(req(BODY), params("W01"));
		expect(res.status).toBe(403);
		expect(setStatusTinggalMock).not.toHaveBeenCalled();
	});
});
