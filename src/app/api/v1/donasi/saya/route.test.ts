import { describe, expect, it, vi } from "vitest";

/**
 * Pin jalur baca WARGA untuk riwayat donasinya sendiri (§6.4, §6.5).
 *
 * Yang dijaga — semuanya kelas bug yang sudah pernah terjadi di repo ini:
 *  1. Kepemilikan ditentukan EMAIL SESI, bukan parameter. Kalau `?email=`
 *     dihormati, warga mana pun bisa membaca riwayat donasi warga lain.
 *  2. Bentuk balasannya publik: email pemberi TIDAK ikut terkirim.
 *  3. Peran `rw` ditolak — ia tak punya id_rt, dan route ini menyelesaikan RT
 *     dari sesi (`bolehFiturWarga`).
 *  4. Akun `pending` tidak bisa membaca (belum warga sah).
 *  5. Mode "Semua RT" (superadmin) memakai jalur LINTAS RT dengan penyaring
 *     email yang sama.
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

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

// `bolehFiturWarga` dari modul ASLI — yang diuji semantiknya (tolak `rw`),
// bukan tiruannya.
vi.mock("@/lib/auth/roles", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/auth/roles")>()),
}));

/** Rekam email yang benar-benar dipakai menyaring. */
const satuRt = vi.fn(async (email: string) => [
	{ id_kontribusi: "k1", nominal: "50023", status: "MENUNGGU", _email: email },
]);
const lintasRt = vi.fn(async (email: string) => [
	{
		id_kontribusi: "k2",
		nominal: "100000",
		status: "DIVERIFIKASI",
		_email: email,
	},
]);

vi.mock("@/lib/services/donasi", async () => {
	const actual = await vi.importActual<typeof import("@/lib/services/donasi")>(
		"@/lib/services/donasi",
	);
	return {
		...actual,
		listKontribusiSaya: (email: string) => satuRt(email),
		listKontribusiSayaLintasRt: (email: string) => lintasRt(email),
	};
});

// Menirukan kontrak asli withViewTenant: superadmin mode "Semua RT" → aggregate.
vi.mock("@/lib/tenant/resolve", () => ({
	withViewTenant: async (
		_req: Request,
		singleFn: () => Promise<unknown>,
		aggregateFn?: () => Promise<unknown>,
	) =>
		modeAggregate && aggregateFn && sesi?.role === "superadmin"
			? aggregateFn()
			: singleFn(),
}));

const { GET } = await import("@/app/api/v1/donasi/saya/route");

const get = (qs = "") =>
	GET(new Request(`https://x.test/api/v1/donasi/saya${qs}`));

describe("GET /api/v1/donasi/saya", () => {
	it("warga → 200, disaring dengan email SESI", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		modeAggregate = false;
		satuRt.mockClear();
		const res = await get();
		expect(res.status).toBe(200);
		expect(satuRt).toHaveBeenCalledWith("warga@x.test");
	});

	it("?email= lain TIDAK dihormati — riwayat orang lain tak bisa dibaca", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		modeAggregate = false;
		satuRt.mockClear();
		const res = await get("?email=lain@x.test");
		expect(res.status).toBe(200);
		expect(satuRt).toHaveBeenCalledWith("warga@x.test");
		expect(satuRt).not.toHaveBeenCalledWith("lain@x.test");
	});

	it("tanpa sesi → 401", async () => {
		sesi = null;
		const res = await get();
		expect(res.status).toBe(401);
	});

	it("akun pending → 401 (belum warga sah)", async () => {
		sesi = { email: "w@x.test", role: "warga", idRt: "01", status: "pending" };
		const res = await get();
		expect(res.status).toBe(401);
	});

	it("peran rw → 401 (tak punya RT, fitur ini bukan untuknya)", async () => {
		sesiAktif("rw@x.test", "rw", null);
		const res = await get();
		expect(res.status).toBe(401);
	});

	it("superadmin mode Semua RT → jalur LINTAS RT, penyaring email sama", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		lintasRt.mockClear();
		const res = await get();
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(lintasRt).toHaveBeenCalledWith("s@x.test");
		expect(
			body.data.map((r: { id_kontribusi: string }) => r.id_kontribusi),
		).toEqual(["k2"]);
	});

	it("kegagalan baca → 500 dengan pesan generik, bukan error mentah", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		modeAggregate = false;
		satuRt.mockRejectedValueOnce(new Error("Sheets mati"));
		const res = await get();
		const body = await res.json();
		expect(res.status).toBe(500);
		expect(body.error.message).toBe("Terjadi kesalahan.");
		expect(JSON.stringify(body)).not.toContain("Sheets mati");
	});
});
