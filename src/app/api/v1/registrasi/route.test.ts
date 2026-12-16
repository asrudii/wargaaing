import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: menyetujui pendaftar harus mengembalikan DAFTAR AKUN terbaru juga.
 *
 * PATCH /registrasi sudah membalas `antrean` segar (baris pendaftar langsung
 * hilang dari tab Pendaftar). Tapi penyetujuan juga mengubah STATUS AKUN, dan
 * halaman Akun membaca lewat cache yang sama (`listUsers()` di sheets/users.ts).
 * Dulu klien cuma `invalidateQueries(["users"])`, jadi refetch bisa mendarat di
 * instance serverless yang snapshot 60 detiknya belum dibuang → akun yang baru
 * disetujui tetap tampil "pending" sampai halaman di-reload (laporan 12 Sep).
 *
 * Mock sengaja beda antara daftar cached dan segar.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const CACHED_USERS = [
	{ email: "baru@x.test", status: "pending", role: "warga", idRt: "01" },
];
const SEGAR_USERS = [
	{ email: "baru@x.test", status: "aktif", role: "warga", idRt: "01" },
];

/** Dipakai test guard pintu kedua (§5.5). */
const GUARD_USERS = [
	{ email: "ketua01@x.test", role: "ketua", status: "aktif", idRt: "01" },
	{
		email: "sekretaris01@x.test",
		role: "sekretaris",
		status: "aktif",
		idRt: "01",
	},
	{
		email: "warga-pending@x.test",
		role: "warga",
		status: "pending",
		idRt: "01",
	},
	{ email: "warga-aktif@x.test", role: "warga", status: "aktif", idRt: "01" },
	{ email: "warga-rt02@x.test", role: "warga", status: "pending", idRt: "02" },
	{
		email: "ketua-pending@x.test",
		role: "ketua",
		status: "pending",
		idRt: "01",
	},
];

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: { status: "aktif", ...sesi } } : null),
}));

vi.mock("@/lib/auth/roles", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/auth/roles")>()),
}));

vi.mock("@/lib/services/registrasi", async () => {
	const asli = await vi.importActual<
		typeof import("@/lib/services/registrasi")
	>("@/lib/services/registrasi");
	return {
		...asli,
		KlaimTidakValidError: asli.KlaimTidakValidError,
		listRegistrasiPendingFresh: vi.fn(async () => []),
		setujuiRegistrasi: vi.fn(async () => ({
			email: "baru@x.test",
			status: "aktif",
		})),
		tolakRegistrasi: vi.fn(async () => ({})),
		// Dua fixture sekaligus: CACHED_USERS untuk kontrak cache basi di bawah,
		// GUARD_USERS untuk guard pintu kedua (§5.5). Digabung supaya satu mock
		// melayani keduanya tanpa saling menutupi.
		listUsers: vi.fn(async () => [...CACHED_USERS, ...GUARD_USERS]),
	};
});

vi.mock("@/app/api/v1/users/route", () => ({
	daftarAkun: vi.fn(async (_aktorIdRt: string, fresh: boolean) => ({
		users: fresh ? SEGAR_USERS : CACHED_USERS,
		rt: [{ id_rt: "01", nama_rt: "RT 01", rw: "03" }],
	})),
}));

const { PATCH } = await import("@/app/api/v1/registrasi/route");

const req = (body: unknown) =>
	new Request("https://x.test/api/v1/registrasi", {
		method: "PATCH",
		body: JSON.stringify(body),
	});

describe("PATCH /api/v1/registrasi — balikin daftar akun terbaru", () => {
	it("superadmin: respons memuat antrean + users SEGAR", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };

		const res = await PATCH(req({ email: "baru@x.test", keputusan: "aktif" }));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.antrean).toEqual([]);
		expect(body.data.users).toEqual(SEGAR_USERS);
	});

	it("akun yang disetujui tidak lagi 'pending' di daftar yang dikirim", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const body = await (
			await PATCH(req({ email: "baru@x.test", keputusan: "aktif" }))
		).json();

		// Versi cached masih "pending" — kalau route memakai itu, assertion gagal.
		expect(CACHED_USERS[0].status).toBe("pending");
		expect(body.data.users[0].status).toBe("aktif");
	});

	it("pengurus RT: tidak mengirim daftar akun (tak perlu, /akun dipandu sendiri)", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };

		const res = await PATCH(req({ email: "baru@x.test", keputusan: "aktif" }));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.users).toBeUndefined();
	});
});

/**
 * PINTU KEDUA (§5.5).
 *
 * Guard `/registrasi` dulu HANYA memeriksa `idRt` target. Akibatnya, di dalam
 * RT yang sama, Ketua/Sekretaris aktif bisa:
 *
 * 1. `keputusan: "aktif"` pada akun pengurus → service dulu menulis
 *    `{status:"aktif", role:"warga"}`, jadi `role` target DITIMPA jadi warga.
 *    Demosi senyap: tanpa error, tanpa jejak di UI.
 * 2. `keputusan: "ditolak"` pada pengurus aktif → status jadi "ditolak", dan
 *    §5.1 (`pengurusEfektif`) membuat akun itu terkunci dari seluruh aplikasi.
 *
 * Keduanya melanggar §4 non-goals. Dua test pertama adalah regresi yang paling
 * mudah lolos tanpa sadar, karena bug-nya tidak bersuara.
 */
describe("PATCH /api/v1/registrasi — pintu kedua: pengurus tidak bisa menyentuh pengurus", () => {
	it("demosi senyap: keputusan 'aktif' pada pengurus → 403 TARGET_PENGURUS", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		for (const email of ["sekretaris01@x.test", "ketua-pending@x.test"]) {
			const res = await PATCH(req({ email, keputusan: "aktif" }));
			expect(res.status).toBe(403);
			expect((await res.json()).error.code).toBe("TARGET_PENGURUS");
		}
	});

	it("melumpuhkan pengurus aktif: keputusan 'ditolak' → 403", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(
			req({
				email: "sekretaris01@x.test",
				keputusan: "ditolak",
				catatan: "coba lumpuhkan",
			}),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("TARGET_PENGURUS");
	});

	it("akun yang sudah diputuskan tidak bisa diputuskan lagi → 403", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(
			req({ email: "warga-aktif@x.test", keputusan: "aktif" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("STATUS_TIDAK_VALID");
	});

	it("pendaftar RT lain → 403", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(
			req({ email: "warga-rt02@x.test", keputusan: "aktif" }),
		);
		expect(res.status).toBe(403);
	});

	it("jalur sah tetap jalan: warga pending RT-nya → 200", async () => {
		sesi = { email: "ketua01@x.test", role: "ketua", idRt: "01" };
		const res = await PATCH(
			req({ email: "warga-pending@x.test", keputusan: "aktif" }),
		);
		expect(res.status).toBe(200);
	});

	it("aktor non-aktif tidak berwenang, walau perannya ketua", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			status: "pending",
		};
		expect(
			(await PATCH(req({ email: "warga-pending@x.test", keputusan: "aktif" })))
				.status,
		).toBe(403);
	});
});

describe("PATCH /api/v1/registrasi — pengurus tanpa id_rt = antrean global", () => {
	/*
	 * REGRESI (review 13 Sep). `listRegistrasiPending()` dan
	 * `listRegistrasiPendingFresh()` menyaring `(!idRtApprover || u.idRt ===
	 * idRtApprover)`; id_rt kosong = SEMUA RT. Ketua tanpa id_rt bisa
	 * memutuskan pendaftar RT lain tanpa pernah melihatnya di antreannya.
	 */
	it("→ 403 RT_BELUM_DIPILIH, keputusan tidak diteruskan ke service", async () => {
		sesi = { email: "ketua-tanpa-rt@x.test", role: "ketua", idRt: null };
		const { setujuiRegistrasi } = await import("@/lib/services/registrasi");
		(setujuiRegistrasi as ReturnType<typeof vi.fn>).mockClear();

		const res = await PATCH(
			req({ email: "warga-pending@x.test", keputusan: "aktif" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RT_BELUM_DIPILIH");
		expect(setujuiRegistrasi).not.toHaveBeenCalled();
	});
});
