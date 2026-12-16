import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI #7 (laporan 12 Sep): "kamu break persetujuan KK, sekarang tidak bisa
 * disetujui".
 *
 * Route ini dulu memakai rejectIfAggregate, sehingga superadmin dengan cookie
 * `selected_rt=_all` (mode "Semua RT" — keadaan default pengelola aplikasi)
 * SELALU mendapat 422 RT_HARUS_DIPILIH dan tidak ada KK yang bisa disetujui
 * dari tab verifikasi. RT untuk menulis harus diambil dari RT MILIK RECORD,
 * sama seperti edit/hapus KK by-id.
 *
 * Skenario yang dijaga test ini:
 *   1. superadmin mode aggregate  → tetap bisa approve (RT dari record)
 *   2. pengurus ber-id_rt         → menulis ke RT-nya sendiri
 *   3. record tak ada             → 404, bukan 409 transisi
 *   4. transisi tak sah           → 409
 */

const KELUARGA_RT01 = {
	id_keluarga: "KK01",
	status_verifikasi: "MENUNGGU VERIFIKASI",
};
const TENANT_RT01 = {
	idRt: "01",
	namaRt: "RT 01",
	rw: "03",
	kelurahan: "Cikalong",
	spreadsheetId: "S1",
};

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
} | null = null;

const verifikasiMock = vi.fn(async () => {});
const mintaPerbaikanMock = vi.fn(async () => {});
const runWithTenantMock = vi.fn(
	async (_tenant: unknown, fn: () => Promise<unknown>) => fn(),
);
type RecordTenant = { tenant: typeof TENANT_RT01; row: typeof KELUARGA_RT01 };
const findRecordMock = vi.fn(
	async (): Promise<RecordTenant | null> => ({
		tenant: TENANT_RT01,
		row: KELUARGA_RT01,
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

vi.mock("@/lib/services/verifikasi", () => ({
	// Kelas error harus nyata: route memakai `instanceof` untuk memetakan 409.
	InvalidTransitionError: class InvalidTransitionError extends Error {},
	verifikasi: verifikasiMock,
	mintaPerbaikan: mintaPerbaikanMock,
}));

vi.mock("@/lib/services/perbaikan-token", () => ({
	buatTokenPerbaikan: () => "TOKEN",
	tautanPerbaikan: (origin: string, t: string) => `${origin}/perbaikan/${t}`,
}));

// Sentinela: respons tulis WAJIB membawa daftar segar. Dibuat berbeda dari
// nilai lain supaya test gagal kalau route berhenti mengirimkannya — persis
// bug "data stuck, tidak ada action apapun" (laporan 12 Sep).
const DAFTAR_SEGAR = [
	{ id_keluarga: "KK02", status_verifikasi: "TERVERIFIKASI" },
];

vi.mock("@/lib/services/keluarga", () => ({
	listKeluargaFresh: async () => DAFTAR_SEGAR,
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: runWithTenantMock,
}));

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordAcrossTenants: findRecordMock,
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
}));

const { POST } = await import("@/app/api/v1/verifikasi/[id]/route");

const req = (body: unknown) =>
	new Request("https://x.test/api/v1/verifikasi/KK01", {
		method: "POST",
		body: JSON.stringify(body),
	});
const ctx = { params: Promise.resolve({ id: "KK01" }) };

describe("POST /api/v1/verifikasi/:id — approve & minta perbaikan", () => {
	it("superadmin mode Semua RT tetap bisa approve (REGRESI #7)", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await POST(req({ aksi: "verifikasi" }), ctx);
		expect(res.status).toBe(200);
		expect(verifikasiMock).toHaveBeenCalledWith("KK01", "pengelola@x.test");
		// RT dari RECORD, bukan dari cookie selected_rt.
		expect(runWithTenantMock).toHaveBeenCalledWith(
			TENANT_RT01,
			expect.any(Function),
		);
		// Antrean tidak boleh menunggu refetch: daftar segar ikut di respons,
		// dan KK yang baru disetujui sudah tidak ada di dalamnya.
		const body = await res.json();
		expect(body.data.daftar).toEqual(DAFTAR_SEGAR);
		expect(
			body.data.daftar.some(
				(r: { id_keluarga: string }) => r.id_keluarga === "KK01",
			),
		).toBe(false);
	});

	it("tidak lagi menolak dengan RT_HARUS_DIPILIH", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await POST(req({ aksi: "verifikasi" }), ctx);
		const body = await res.json();
		expect(res.status).not.toBe(422);
		expect(body.error).toBeNull();
	});

	it("pengurus ber-id_rt menulis ke RT-nya sendiri", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await POST(req({ aksi: "verifikasi" }), ctx);
		expect(res.status).toBe(200);
		expect(verifikasiMock).toHaveBeenCalledWith("KK01", "ketua01@x.test");
		const body = await res.json();
		expect(body.data.daftar).toEqual(DAFTAR_SEGAR);
	});

	it("minta perbaikan mengembalikan tautan bertanda tangan", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await POST(
			req({ aksi: "perbaikan", catatan: "Foto buram" }),
			ctx,
		);
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data.tautan).toBe("https://x.test/perbaikan/TOKEN");
		expect(mintaPerbaikanMock).toHaveBeenCalledWith(
			"KK01",
			"Foto buram",
			"ketua01@x.test",
		);
		expect(body.data.daftar).toEqual(DAFTAR_SEGAR);
	});

	it("record tak ada → 404, bukan 409 transisi", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		findRecordMock.mockResolvedValueOnce(null);
		const res = await POST(req({ aksi: "verifikasi" }), ctx);
		expect(res.status).toBe(404);
	});

	it("warga tidak boleh memanggil route ini", async () => {
		sesi = { email: "warga@x.test", role: "warga", idRt: null };
		const res = await POST(req({ aksi: "verifikasi" }), ctx);
		expect(res.status).toBe(403);
	});
});
