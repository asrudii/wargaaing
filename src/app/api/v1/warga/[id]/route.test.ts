import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: EDIT warga harus mengembalikan daftar warga TERBARU.
 *
 * Kelas bug yang sama dengan KK (lihat route.test.ts keluarga): `cached()`
 * menyimpan snapshot di variabel module dan tiap instance serverless punya
 * salinannya sendiri, jadi refetch klien bisa mendarat di instance yang masih
 * basi. Respons tulis karena itu wajib membawa daftar SEGAR.
 *
 * `listWargaFresh` dibuat BERBEDA dari nilai cached supaya test gagal kalau
 * route keliru memakai versi cache / tidak mengirim daftar.
 */

const CACHED = [
	{ id_warga: "W01", nama_lengkap: "Lama", id_keluarga: "KK01" },
	{ id_warga: "W02", nama_lengkap: "Tetap", id_keluarga: "KK01" },
];
const FRESH = [{ id_warga: "W02", nama_lengkap: "Tetap", id_keluarga: "KK01" }];
// Record dibaca lewat versi fresh (owner-check + token If-Match): W01 harus
// TERBACA di sini meski sudah tidak ada di daftar segar. Dua hal berbeda:
// "record masih ada untuk ditulis" vs "daftar terkini tidak memuatnya lagi".
const READ = [
	{ id_warga: "W01", nama_lengkap: "Lama", id_keluarga: "KK01" },
	{ id_warga: "W02", nama_lengkap: "Tetap", id_keluarga: "KK01" },
];

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	idKeluargaTerkait?: string | null;
} | null = null;

const updateWargaMock = vi.fn(async (id: string, patch: unknown) => ({
	id_warga: id,
	...((patch as object) ?? {}),
}));
const listWargaFreshMock = vi.fn(async () => FRESH);
const findTenantMock = vi.fn(async (id: string) => ({ idRt: id }));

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
	updateWarga: updateWargaMock,
	listWargaFresh: listWargaFreshMock,
	getWarga: async (id: string) => READ.find((w) => w.id_warga === id) ?? null,
	getWargaFresh: async (id: string) =>
		READ.find((w) => w.id_warga === id) ?? null,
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
	aggregateFlat: async () => READ.map((w) => ({ ...w, _id_rt: "01" })),
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/tenant/registry", () => ({
	findTenant: (...a: unknown[]) => findTenantMock(...(a as [string])),
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
	withViewTenant: async (
		_req: Request,
		fn: () => Promise<unknown>,
		_agg?: () => Promise<unknown>,
	) => fn(),
}));

const { PATCH } = await import("@/app/api/v1/warga/[id]/route");

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const patchReq = (id: string, body: unknown) =>
	new Request(`https://x.test/api/v1/warga/${id}`, {
		method: "PATCH",
		headers: { "x-expected-version": "2026-09-12T00:00:00.000Z" },
		body: JSON.stringify(body),
	});

describe("PATCH /api/v1/warga/:id — balikin daftar terbaru", () => {
	it("pengurus: respons memuat row + daftar SEGAR", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		updateWargaMock.mockClear();
		listWargaFreshMock.mockClear();

		const res = await PATCH(
			patchReq("W01", { nama_lengkap: "Nama Baru" }),
			params("W01"),
		);
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.error).toBeNull();
		expect(body.data.row).toMatchObject({ id_warga: "W01" });
		expect(body.data.daftar).toEqual(FRESH);
		expect(listWargaFreshMock).toHaveBeenCalled();
		expect(updateWargaMock).toHaveBeenCalledWith(
			"W01",
			{ nama_lengkap: "Nama Baru" },
			"ketua01@x.test",
			"2026-09-12T00:00:00.000Z",
		);
	});

	it("superadmin: daftar segar dibaca di RT milik record", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		listWargaFreshMock.mockClear();

		const res = await PATCH(patchReq("W01", {}), params("W01"));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.daftar).toEqual(FRESH);
		expect(listWargaFreshMock).toHaveBeenCalled();
	});

	it("daftar yang dikirim bukan versi cached", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		const body = await (await PATCH(patchReq("W01", {}), params("W01"))).json();

		expect(CACHED.some((r) => r.id_warga === "W01")).toBe(true);
		expect(
			body.data.daftar.some((r: { id_warga: string }) => r.id_warga === "W01"),
		).toBe(false);
	});

	it("warga non-anggota KK → 403", async () => {
		sesi = {
			email: "warga@x.test",
			role: "warga",
			idRt: "01",
			idKeluargaTerkait: "KK99",
		};
		updateWargaMock.mockClear();
		const res = await PATCH(patchReq("W01", {}), params("W01"));
		expect(res.status).toBe(403);
		expect(updateWargaMock).not.toHaveBeenCalled();
	});

	it("warga tidak ada → 404", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		const res = await PATCH(patchReq("W99", {}), params("W99"));
		expect(res.status).toBe(404);
	});
});
