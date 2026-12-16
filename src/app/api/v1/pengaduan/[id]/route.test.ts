import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (13 Sep): PATCH /pengaduan/:id selalu 422 RT_HARUS_DIPILIH.
 *
 * Route ini dulu memakai rejectIfAggregate di jalur mutasi-BY-ID. Cookie
 * `selected_rt` tidak pernah ditulis untuk akun ber-id_rt (client hanya
 * mengirim `?rt=` untuk operasi yang memang butuh scope), dan superadmin
 * defaultnya aggregate — jadi guard itu menolak SEMUA orang dengan
 * "Pilih RT spesifik untuk mengubah status aduan", walau aduannya terlihat
 * di daftar. RT untuk menulis harus dari RT MILIK RECORD.
 *
 * Skenario yang dijaga:
 *   1. pengurus ber-id_rt TANPA ?rt=  → menulis ke RT-nya sendiri
 *   2. superadmin mode aggregate      → tetap bisa, RT dari record
 *   3. record tak ada                 → 404 bersih
 *   4. tidak pernah 422 RT_HARUS_DIPILIH
 */

const TENANT_RT01 = {
	idRt: "01",
	namaRt: "RT 01",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheetId: "S1",
};

let sesi: { email: string; role: string; idRt: string | null } | null = null;

const updateMock = vi.fn(async () => ({ id_pengaduan: "AD01" }));
const runWithTenantMock = vi.fn(
	async (_tenant: unknown, fn: () => Promise<unknown>) => fn(),
);
const withSessionTenantMock = vi.fn(
	async (_req: Request, fn: () => Promise<unknown>) => fn(),
);
type Hit = { tenant: typeof TENANT_RT01; row: { id_pengaduan: string } } | null;
const findPerRtMock = vi.fn(
	async (): Promise<Hit> => ({
		tenant: TENANT_RT01,
		row: { id_pengaduan: "AD01" },
	}),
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
}));

vi.mock("@/lib/services/pengaduan", () => ({
	updatePengaduan: updateMock,
	TicketNotFoundError: class TicketNotFoundError extends Error {},
	InvalidTransitionError: class InvalidTransitionError extends Error {},
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: runWithTenantMock,
}));

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordPerRt: findPerRtMock,
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: withSessionTenantMock,
}));

const { PATCH } = await import("@/app/api/v1/pengaduan/[id]/route");

const req = () =>
	new Request("https://x.test/api/v1/pengaduan/AD01", {
		method: "PATCH",
		body: JSON.stringify({ status_aduan: "DIPROSES" }),
	});
const ctx = { params: Promise.resolve({ id: "AD01" }) };

describe("PATCH /api/v1/pengaduan/:id — tenant dari RECORD, bukan pilihan RT", () => {
	it("pengurus TANPA ?rt= tidak ditolak RT_HARUS_DIPILIH", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(req(), ctx);
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.error).toBeNull();
		expect(updateMock).toHaveBeenCalled();
	});

	it("superadmin mode Semua RT bisa ubah status (RT dari record)", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(200);
		expect(findPerRtMock).toHaveBeenCalledWith(
			"pengaduan",
			"id_pengaduan",
			"AD01",
		);
		expect(runWithTenantMock).toHaveBeenCalledWith(
			TENANT_RT01,
			expect.any(Function),
		);
	});

	it("record tak ada → 404 bersih, bukan 422/500", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		findPerRtMock.mockResolvedValueOnce(null);
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(404);
	});

	it("warga tidak boleh mengubah status aduan", async () => {
		sesi = { email: "warga@x.test", role: "warga", idRt: null };
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(403);
	});

	it("tidak pernah membalas 422 RT_HARUS_DIPILIH", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(req(), ctx);
		const body = await res.json();
		expect(body.error?.code).not.toBe("RT_HARUS_DIPILIH");
	});
});
