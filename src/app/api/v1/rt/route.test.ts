import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: tambah/edit RT harus mengembalikan daftar registry TERBARU.
 *
 * `listRtAdmin()` membaca lewat `cached(CACHE_KEY, ...)` — snapshot di variabel
 * module, dan tiap instance serverless Vercel punya salinannya sendiri. Mutasi
 * hanya membuang cache instance yang melayani request; refetch klien bisa
 * mendarat di instance lain yang masih menyajikan snapshot 60 detik → RT baru
 * atau hasil edit tidak tampil sampai halaman di-reload (laporan 12 Sep).
 *
 * Dua cacat yang dipin di sini:
 *   1. POST /rt balikannya dulu cuma ROW, tanpa daftar.
 *   2. PATCH /rt/:id mengambil baris dari `listRtAdmin()` (CACHE), jadi RT yang
 *      baru diedit bisa tampil dengan nilai LAMA.
 *
 * Mock sengaja dibuat berbeda antara versi cached dan segar.
 */

const CACHED = [
	{
		id_rt: "01",
		nama_rt: "Lama",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheet_id: "S1",
		is_aktif: true,
	},
];
const FRESH = [
	{
		id_rt: "01",
		nama_rt: "Baru",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheet_id: "S1",
		is_aktif: true,
	},
	{
		id_rt: "02",
		nama_rt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheet_id: "S2",
		is_aktif: true,
	},
];

let sesi: { email: string; role: string; idRt: string | null } | null = null;

const tambahRtMock = vi.fn(async (input: { id_rt: string }) => ({
	...FRESH[1],
	id_rt: input.id_rt,
}));
const editRtMock = vi.fn(async () => undefined);
const listRtAdminMock = vi.fn(async () => CACHED);
const listRtAdminFreshMock = vi.fn(async () => FRESH);

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/services/rt-admin", async () => {
	const asli = await vi.importActual<typeof import("@/lib/services/rt-admin")>(
		"@/lib/services/rt-admin",
	);
	return {
		// Kelas error harus NYATA: route memakai `instanceof` untuk memetakan 409.
		RtDuplicateError: asli.RtDuplicateError,
		RtSheetError: asli.RtSheetError,
		tambahRt: tambahRtMock,
		editRt: editRtMock,
		listRtAdmin: listRtAdminMock,
		listRtAdminFresh: listRtAdminFreshMock,
	};
});

const { POST } = await import("@/app/api/v1/rt/route");
const { PATCH } = await import("@/app/api/v1/rt/[id]/route");

const postBody = {
	id_rt: "02",
	nama_rt: "RT 02",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheet_id: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
};

describe("POST /api/v1/rt — balikin daftar registry terbaru", () => {
	it("respons memuat row + daftar SEGAR", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		listRtAdminFreshMock.mockClear();

		const res = await POST(
			new Request("https://x.test/api/v1/rt", {
				method: "POST",
				body: JSON.stringify(postBody),
			}),
		);
		expect(res.status).toBe(201);

		const body = await res.json();
		expect(body.data.row).toMatchObject({ id_rt: "02" });
		expect(body.data.daftar).toEqual(FRESH);
		expect(listRtAdminFreshMock).toHaveBeenCalled();
	});

	it("daftar yang dikirim bukan versi cached", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const body = await (
			await POST(
				new Request("https://x.test/api/v1/rt", {
					method: "POST",
					body: JSON.stringify(postBody),
				}),
			)
		).json();

		// RT 02 ada di versi segar, tidak ada di versi cached.
		expect(CACHED.some((r) => r.id_rt === "02")).toBe(false);
		expect(
			body.data.daftar.some((r: { id_rt: string }) => r.id_rt === "02"),
		).toBe(true);
	});

	it("bukan superadmin → 403", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		tambahRtMock.mockClear();
		const res = await POST(
			new Request("https://x.test/api/v1/rt", {
				method: "POST",
				body: JSON.stringify(postBody),
			}),
		);
		expect(res.status).toBe(403);
		expect(tambahRtMock).not.toHaveBeenCalled();
	});
});

describe("PATCH /api/v1/rt/:id — balikin daftar registry terbaru", () => {
	it("row diambil dari versi SEGAR, bukan cache (nilai lama)", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		listRtAdminFreshMock.mockClear();

		const res = await PATCH(
			new Request("https://x.test/api/v1/rt/01", {
				method: "PATCH",
				body: JSON.stringify({ nama_rt: "Baru" }),
			}),
			{ params: Promise.resolve({ id: "01" }) },
		);
		expect(res.status).toBe(200);

		const body = await res.json();
		// Versi cached masih "Lama" — kalau route memakai itu, assertion gagal.
		expect(CACHED[0].nama_rt).toBe("Lama");
		expect(body.data.row.nama_rt).toBe("Baru");
		expect(body.data.daftar).toEqual(FRESH);
		expect(editRtMock).toHaveBeenCalled();
	});

	it("daftar segar ikut dikirim untuk toggle aktif/nonaktif", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(
			new Request("https://x.test/api/v1/rt/01", {
				method: "PATCH",
				body: JSON.stringify({ is_aktif: false }),
			}),
			{ params: Promise.resolve({ id: "01" }) },
		);
		const body = await res.json();
		expect(body.data.daftar).toEqual(FRESH);
	});

	it("id tak ada di daftar SEGAR → 404", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		editRtMock.mockClear();
		const res = await PATCH(
			new Request("https://x.test/api/v1/rt/99", {
				method: "PATCH",
				body: JSON.stringify({ nama_rt: "X" }),
			}),
			{ params: Promise.resolve({ id: "99" }) },
		);
		// Keberadaan diperiksa dari daftar SEGAR, bukan cache: cache bisa bilang
		// "tidak ada" padahal barisnya sudah ada di spreadsheet.
		expect(res.status).toBe(404);
		expect(editRtMock).not.toHaveBeenCalled();
	});

	it("RT yang hanya ada di daftar SEGAR tetap bisa diedit (bukan 404 palsu)", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		editRtMock.mockClear();
		// RT 02 ada di FRESH, tidak ada di CACHED.
		const res = await PATCH(
			new Request("https://x.test/api/v1/rt/02", {
				method: "PATCH",
				body: JSON.stringify({ nama_rt: "RT 02 Baru" }),
			}),
			{ params: Promise.resolve({ id: "02" }) },
		);
		expect(res.status).toBe(200);
		expect(editRtMock).toHaveBeenCalled();
	});
});
