import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (13 Sep): POST /surat/ajukan selalu 422 RT_HARUS_DIPILIH.
 *
 * rejectIfAggregate dulu dipakai di jalur ini. Cookie `selected_rt` hanya
 * ditulis oleh switcher superadmin; akun warga/pengurus tidak punya cookie
 * itu, dan client TIDAK mengirim `?rt=` untuk ajukan-surat — sehingga guard
 * membaca "tanpa RT" = aggregate dan menolak SEMUA ORANG.
 *
 * Terbukti di produksi 13 Sep dengan akun pengurus asli:
 *   POST /surat/ajukan tanpa ?rt= → 422 RT_HARUS_DIPILIH
 *   POST /surat/ajukan?rt=01      → 409 AKUN_BELUM_TERIKAT  (bisnis jalan)
 *
 * CATATAN MUTASI (penting): versi pertama test ini LOLOS PALSU saat
 * dimutasi, karena mock sesi tidak punya `status: "aktif"` — route balas
 * 401 UNAUTHORIZED lebih dulu dan assertion "bukan RT_HARUS_DIPILIH" ikut
 * hijau. Sesi mock WAJIB lengkap, dan tiap test mengunci status spesifik.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

/** Sesi aktif yang sudah melewati gerbang status. */
const sesiAktif = (email: string, role: string, idRt: string | null) => {
	sesi = { email, role, idRt, status: "aktif" };
};

const ajukanMock = vi.fn(async () => ({
	nomor_tiket: "T-1",
	id_surat: "SR01",
}));
type Akun = { idKeluargaTerkait: string; nikKlaim: string } | null;
const getRawByEmailMock = vi.fn(
	async (): Promise<Akun> => ({
		idKeluargaTerkait: "KK01",
		nikKlaim: "3273010101010001",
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
	// Fitur per-warga tak berlaku untuk `rw`: dia org-wide, tak punya id_rt
	// maupun idKeluargaTerkait. Cerminan `bolehFiturWarga` yang asli.
	bolehFiturWarga: (role: string) => role !== "rw",
}));

vi.mock("@/lib/sheets/users", () => ({
	getRawByEmail: getRawByEmailMock,
}));

vi.mock("@/lib/services/surat", () => ({
	ajukanSurat: ajukanMock,
	WargaTidakDitemukanError: class WargaTidakDitemukanError extends Error {},
	SuratNotFoundError: class SuratNotFoundError extends Error {},
	InvalidSuratTransitionError: class InvalidSuratTransitionError extends Error {},
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordPerRt: async () => null,
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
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

const { POST } = await import("@/app/api/v1/surat/ajukan/route");

const req = (url = "https://x.test/api/v1/surat/ajukan") =>
	new Request(url, {
		method: "POST",
		body: JSON.stringify({
			jenis_surat: "Surat Keterangan Domisili",
			keperluan: "Untuk keperluan administrasi bank",
			no_hp: "081234567890",
			pernyataan_benar: true,
		}),
	});

describe("POST /api/v1/surat/ajukan — warga tidak butuh ?rt=", () => {
	it("warga TANPA ?rt= tembus guard → 201 (bukan 422)", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		const res = await POST(req());
		const body = await res.json();
		expect(res.status).toBe(201);
		expect(body.error).toBeNull();
		expect(ajukanMock).toHaveBeenCalled();
	});

	it("pengurus TANPA ?rt= tembus guard → 201", async () => {
		sesiAktif("ketua01@x.test", "ketua", "01");
		const res = await POST(req());
		expect(res.status).toBe(201);
	});

	it("tidak ada jalur yang membalas 422 RT_HARUS_DIPILIH", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		const res = await POST(req());
		const body = await res.json();
		expect(res.status).not.toBe(422);
		expect(body.error?.code).not.toBe("RT_HARUS_DIPILIH");
	});

	it("akun belum terikat KK → 409 bisnis, bukan 422 guard", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		getRawByEmailMock.mockResolvedValueOnce(null);
		const res = await POST(req());
		const body = await res.json();
		expect(res.status).toBe(409);
		expect(body.error?.code).toBe("AKUN_BELUM_TERIKAT");
	});
});
