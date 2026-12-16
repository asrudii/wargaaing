import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: setiap EDIT dan HAPUS KK harus mengembalikan daftar KK TERBARU.
 *
 * Laporan 12 Sep: "hapus akun berhasil tapi data tidak muncul yang terbaru
 * setelah hapus, harus refresh dulu" — lalu kelas yang sama muncul lagi di
 * antrean verifikasi. Akarnya: `cached()` menyimpan snapshot di variabel
 * MODULE, dan tiap instance serverless Vercel punya salinan modul sendiri.
 * Mutasi membuang cache di instance A, sementara refetch klien mendarat di
 * instance B yang masih menyajikan snapshot 60 detik.
 *
 * Karena itu respons tulis WAJIB membawa daftar SEGAR, sehingga klien tidak
 * bergantung pada refetch sama sekali.
 *
 * Test ini sengaja membuat `listKeluargaFresh` BERBEDA dari nilai cached:
 * baris yang diedit/dihapus hanya hilang di versi segar. Jadi kalau route
 * keliru memakai `listKeluarga` (atau tidak mengirim daftar sama sekali),
 * assertion-nya gagal — bukan sekadar ikut hijau.
 */

const CACHED = [
	{ id_keluarga: "KK01", nama_kepala_keluarga: "Lama", is_aktif: "TRUE" },
	{ id_keluarga: "KK02", nama_kepala_keluarga: "Tetap", is_aktif: "TRUE" },
];
// Versi segar: KK01 sudah tidak ada / sudah bernama baru.
const FRESH = [
	{ id_keluarga: "KK02", nama_kepala_keluarga: "Tetap", is_aktif: "TRUE" },
];

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	idKeluargaTerkait?: string | null;
} | null = null;

const updateKeluargaMock = vi.fn(async (id: string) => ({
	id_keluarga: id,
	nama_kepala_keluarga: "Baru",
}));
const deleteKeluargaMock = vi.fn(async () => undefined);
const listKeluargaMock = vi.fn(async () => CACHED);
const listKeluargaFreshMock = vi.fn(async () => FRESH);
const findRecordMock = vi.fn(async () =>
	sesi?.idRt ? null : { tenant: { idRt: "01" }, row: { id_keluarga: "KK01" } },
);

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
	// Fitur per-warga tak berlaku untuk `rw` — dia org-wide, tanpa id_rt.
	bolehFiturWarga: (role: string) => role !== "rw",
}));

vi.mock("@/lib/services/keluarga", () => ({
	updateKeluarga: updateKeluargaMock,
	deleteKeluarga: deleteKeluargaMock,
	listKeluarga: listKeluargaMock,
	listKeluargaFresh: listKeluargaFreshMock,
	getKeluargaByIdFresh: async (id: string) =>
		FRESH.find((r) => r.id_keluarga === id) ?? null,
}));

// ConflictError/NotFoundError harus kelas NYATA: route memakai `instanceof`.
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
	aggregateFlat: async () => FRESH,
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordAcrossTenants: (...a: unknown[]) => findRecordMock(...(a as [])),
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
	withViewTenant: async (
		_req: Request,
		fn: () => Promise<unknown>,
		_agg?: () => Promise<unknown>,
	) => fn(),
}));

const { PATCH, DELETE } = await import("@/app/api/v1/keluarga/[id]/route");

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const patchReq = (id: string, body: unknown) =>
	new Request(`https://x.test/api/v1/keluarga/${id}`, {
		method: "PATCH",
		headers: { "x-expected-version": "2026-09-12T00:00:00.000Z" },
		body: JSON.stringify(body),
	});

const deleteReq = (id: string) =>
	new Request(`https://x.test/api/v1/keluarga/${id}`, {
		method: "DELETE",
		headers: { "x-expected-version": "*" },
	});

describe("PATCH /api/v1/keluarga/:id — balikin daftar terbaru", () => {
	it("pengurus: respons memuat row + daftar SEGAR", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		updateKeluargaMock.mockClear();
		listKeluargaFreshMock.mockClear();

		const res = await PATCH(
			patchReq("KK01", { alamat: "Jl. Baru 1" }),
			params("KK01"),
		);
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.error).toBeNull();
		expect(body.data.row).toMatchObject({ id_keluarga: "KK01" });
		// Inti kontraknya: daftar ikut dikirim, dan isinya versi SEGAR.
		expect(body.data.daftar).toEqual(FRESH);
		expect(listKeluargaFreshMock).toHaveBeenCalled();
		expect(updateKeluargaMock).toHaveBeenCalledWith(
			"KK01",
			{ alamat: "Jl. Baru 1" },
			"ketua01@x.test",
			"2026-09-12T00:00:00.000Z",
		);
	});

	it("superadmin: daftar segar dibaca di RT milik record", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		listKeluargaFreshMock.mockClear();

		const res = await PATCH(patchReq("KK01", {}), params("KK01"));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.daftar).toEqual(FRESH);
		expect(listKeluargaFreshMock).toHaveBeenCalled();
	});

	it("daftar yang dikirim BUKAN versi cached (bukti bukan sekadar invalidate)", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		const res = await PATCH(patchReq("KK01", {}), params("KK01"));
		const body = await res.json();

		// KK01 masih ada di cache, tapi tidak boleh ada di respons.
		expect(CACHED.some((r) => r.id_keluarga === "KK01")).toBe(true);
		expect(
			body.data.daftar.some(
				(r: { id_keluarga: string }) => r.id_keluarga === "KK01",
			),
		).toBe(false);
	});

	it("tanpa x-expected-version → 428, tidak menulis", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		updateKeluargaMock.mockClear();
		const res = await PATCH(
			new Request("https://x.test/api/v1/keluarga/KK01", {
				method: "PATCH",
				body: "{}",
			}),
			params("KK01"),
		);
		expect(res.status).toBe(428);
		expect(updateKeluargaMock).not.toHaveBeenCalled();
	});
});

describe("DELETE /api/v1/keluarga/:id — balikin daftar terbaru", () => {
	it("pengurus: respons memuat daftar SEGAR tanpa KK yang dihapus", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			idKeluargaTerkait: null,
		};
		deleteKeluargaMock.mockClear();
		listKeluargaFreshMock.mockClear();

		const res = await DELETE(deleteReq("KK01"), params("KK01"));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.ok).toBe(true);
		expect(body.data.daftar).toEqual(FRESH);
		expect(
			body.data.daftar.some(
				(r: { id_keluarga: string }) => r.id_keluarga === "KK01",
			),
		).toBe(false);
		expect(deleteKeluargaMock).toHaveBeenCalled();
		// `*` = wildcard versi → diteruskan sebagai undefined (tanpa cek versi).
		expect(deleteKeluargaMock).toHaveBeenCalledWith(
			"KK01",
			"ketua01@x.test",
			undefined,
		);
	});

	it("superadmin: daftar segar ikut dikirim", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await DELETE(deleteReq("KK01"), params("KK01"));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.data.daftar).toEqual(FRESH);
		expect(listKeluargaFreshMock).toHaveBeenCalled();
	});

	it("warga biasa → 403, tidak menghapus", async () => {
		sesi = {
			email: "warga@x.test",
			role: "warga",
			idRt: "01",
			idKeluargaTerkait: "KK01",
		};
		deleteKeluargaMock.mockClear();
		const res = await DELETE(deleteReq("KK01"), params("KK01"));
		expect(res.status).toBe(403);
		expect(deleteKeluargaMock).not.toHaveBeenCalled();
	});

	it("KK tidak ada di RT mana pun → 404", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		findRecordMock.mockResolvedValueOnce(null);
		const res = await DELETE(deleteReq("KK99"), params("KK99"));
		expect(res.status).toBe(404);
	});
});
