import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (13 Sep): PATCH /surat/:id selalu 422 RT_HARUS_DIPILIH untuk
 * superadmin mode "Semua RT" DAN untuk pengurus tanpa ?rt=.
 *
 * rejectIfAggregate di jalur mutasi-by-id ini menolak SETIAP keputusan surat
 * karena superadmin defaultnya aggregate (cookie selected_rt kosong), sama
 * seperti kelas bug verifikasi/[id] (12 Sep). RT untuk menulis diambil dari
 * RT MILIK RECORD.
 *
 * CATATAN MUTASI: mock sesi WAJIB lengkap (role yang lolos bolehApprove).
 * tanpa itu route balas 401 dan assertion negatif lolos palsu.
 */

const TENANT_RT01 = {
	idRt: "01",
	namaRt: "RT 01",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheetId: "S1",
};

let sesi: { email: string; role: string; idRt: string | null } | null = null;
const sesiAktif = (email: string, role: string, idRt: string | null) => {
	sesi = { email, role, idRt };
};

const putuskanMock = vi.fn(async () => ({
	id_surat: "SR01",
	status_surat: "DISETUJUI",
	nomor_surat: "001/RT01/2026",
}));
const runWithTenantMock = vi.fn(
	async (_t: unknown, fn: () => Promise<unknown>) => fn(),
);
const withSessionTenantMock = vi.fn(
	async (_req: Request, fn: () => Promise<unknown>) => fn(),
);
type Hit = { tenant: typeof TENANT_RT01; row: { id_surat: string } } | null;
const findPerRtMock = vi.fn(
	async (): Promise<Hit> => ({
		tenant: TENANT_RT01,
		row: { id_surat: "SR01" },
	}),
);

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	bolehApprove: (role: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role),
	isPengurus: (role: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role),
	// Fixture test tidak selalu membawa `status`; anggap aktif (= kontrak lama).
	// Semantik asli diuji di src/lib/auth/roles.test.ts.
	bolehApproveEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
}));

vi.mock("@/lib/services/surat", () => ({
	putuskanSurat: putuskanMock,
	SuratNotFoundError: class SuratNotFoundError extends Error {},
	InvalidSuratTransitionError: class InvalidSuratTransitionError extends Error {},
	WargaTidakDitemukanError: class WargaTidakDitemukanError extends Error {},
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

vi.mock("@/lib/services/notifikasi", () => ({
	dorong: async () => {},
	pesanSuratBaru: () => ({}),
}));

vi.mock("next/server", async (orig) => {
	const actual = (await (orig as () => Promise<Record<string, unknown>>)()) as
		| Record<string, unknown>
		| undefined;
	return { ...(actual ?? {}), after: (fn: () => unknown) => void fn };
});

const { PATCH } = await import("@/app/api/v1/surat/[id]/route");

const req = (url = "https://x.test/api/v1/surat/SR01") =>
	new Request(url, {
		method: "PATCH",
		body: JSON.stringify({ status_surat: "DISETUJUI" }),
	});
const ctx = { params: Promise.resolve({ id: "SR01" }) };

describe("PATCH /api/v1/surat/:id — putuskan surat tanpa perlu ?rt=", () => {
	it("superadmin mode Semua RT bisa memutuskan → 200", async () => {
		sesiAktif("pengelola@x.test", "superadmin", null);
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(200);
		// RT dari RECORD, bukan cookie selected_rt.
		expect(findPerRtMock).toHaveBeenCalledWith("surat", "id_surat", "SR01");
		expect(runWithTenantMock).toHaveBeenCalledWith(
			TENANT_RT01,
			expect.any(Function),
		);
	});

	it("pengurus TANPA ?rt= bisa memutuskan → 200", async () => {
		sesiAktif("ketua01@x.test", "ketua", "01");
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(200);
		expect(putuskanMock).toHaveBeenCalled();
	});

	it("superadmin dengan ?rt=_all tetap bisa (bukan RT_HARUS_DIPILIH)", async () => {
		sesiAktif("pengelola@x.test", "superadmin", null);
		const res = await PATCH(
			req("https://x.test/api/v1/surat/SR01?rt=_all"),
			ctx,
		);
		expect(res.status).toBe(200);
	});

	it("record tak ada → 404 bersih", async () => {
		sesiAktif("pengelola@x.test", "superadmin", null);
		findPerRtMock.mockResolvedValueOnce(null);
		const res = await PATCH(req(), ctx);
		expect(res.status).toBe(404);
	});

	it("warga tidak boleh memutuskan surat", async () => {
		sesiAktif("warga@x.test", "warga", null);
		const res = await PATCH(req(), ctx);
		// 403, bukan 401: sesinya sah, cuma tidak berwenang. Guard gabungan
		// lama (`!session || !bolehApprove`) membuat kasus ini tampak seperti
		// sesi mati — itu yang bikin interceptor melempar warga ke /masuk.
		expect(res.status).toBe(403);
	});
});
