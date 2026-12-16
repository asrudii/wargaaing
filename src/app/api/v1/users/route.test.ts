import { describe, expect, it, vi } from "vitest";

/**
 * Manajemen akun (§5.2): jangkauan antar-RT + pembatasan FIELD per aktor.
 *
 * Dua hal yang diuji di sini, keduanya lubang keamanan kalau salah:
 * 1. `users` itu tabel GLOBAL (satu email = satu RT). Tanpa filter, superadmin
 *    RT 06 bisa melihat & mengubah akun RT 05.
 * 2. Route ini dulu khusus superadmin. Begitu dibuka untuk Ketua/Sekretaris RT,
 *    yang menjaga bukan UI melainkan pembatasan field: tanpa itu Ketua bisa
 *    mengangkat dirinya sendiri jadi superadmin, atau menonaktifkan pengurus
 *    lain di RT-nya (§4 non-goals).
 */

const registry = [
	{
		idRt: "rt05",
		namaRt: "RT 05",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "S5",
	},
	{
		idRt: "rt06",
		namaRt: "RT 06",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "S6",
	},
];

const users = [
	{
		email: "pengelola@x.test",
		nama: "Pengelola",
		role: "superadmin",
		status: "aktif",
		idRt: null,
	},
	{
		email: "ketua05@x.test",
		nama: "Ketua 05",
		role: "ketua",
		status: "aktif",
		idRt: "rt05",
	},
	{
		email: "ketua06@x.test",
		nama: "Ketua 06",
		role: "ketua",
		status: "aktif",
		idRt: "rt06",
	},
	{
		email: "sekretaris05@x.test",
		nama: "Sekretaris 05",
		role: "sekretaris",
		status: "aktif",
		idRt: "rt05",
	},
	{
		email: "warga-aktif@x.test",
		nama: "Warga Aktif 05",
		role: "warga",
		status: "aktif",
		idRt: "rt05",
	},
	{
		email: "baru@x.test",
		nama: "Pendaftar",
		role: "warga",
		status: "pending",
		idRt: "rt05",
	},
	{
		email: "warga-nonaktif@x.test",
		nama: "Warga Nonaktif 05",
		role: "warga",
		status: "nonaktif",
		idRt: "rt05",
	},
	{
		email: "baru06@x.test",
		nama: "Pendaftar 06",
		role: "warga",
		status: "pending",
		idRt: "rt06",
	},
	{
		email: "tanpa-rt@x.test",
		nama: "Belum Pilih RT",
		role: "warga",
		status: "pending",
		idRt: null,
	},
];

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;
const patchTerakhir = vi.fn();
const deleteTerakhir = vi.fn();

vi.mock("@/lib/auth", () => ({
	// `status: "aktif"` sebagai default: di produksi token sesi selalu membawa
	// `status`, dan superadmin bootstrap selalu aktif. Test yang menguji akun
	// non-aktif menimpanya sendiri.
	auth: async () => (sesi ? { user: { status: "aktif", ...sesi } } : null),
}));

// `bolehKelolaAkunEfektif` dari modul asli dipakai apa adanya: test di bawah
// memang menguji semantik "peran + status", bukan tiruannya.
vi.mock("@/lib/auth/roles", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/auth/roles")>()),
}));

// Sentinela: respons mutasi WAJIB membawa daftar SEGAR (bukan hasil cache
// 60 detik). Dibuat berbeda dari `users` supaya test gagal kalau route
// berhenti memakainya — bug "hapus berhasil tapi data lama masih tampil".
// vi.hoisted: vi.mock diangkat ke atas file, jadi nilainya harus ikut terangkat.
const { USERS_SEGAR } = vi.hoisted(() => ({
	USERS_SEGAR: [
		{
			email: "pengelola@x.test",
			nama: "Pengelola",
			role: "superadmin",
			status: "aktif",
			idRt: null,
		},
		{
			email: "ketua05@x.test",
			nama: "Ketua 05",
			role: "ketua",
			status: "aktif",
			idRt: "rt05",
		},
		{
			email: "ketua06@x.test",
			nama: "Ketua 06",
			role: "ketua",
			status: "aktif",
			idRt: "rt06",
		},
	],
}));

vi.mock("@/lib/sheets/users", () => ({
	listUsers: async () => users,
	listUsersFresh: async () => USERS_SEGAR,
	getRawByEmail: async (e: string) =>
		users.find((u) => u.email === e.toLowerCase()) ?? null,
	setUserAccount: async (email: string, patch: unknown) => {
		patchTerakhir(email, patch);
		return { ...users.find((u) => u.email === email), ...(patch as object) };
	},
	deleteUser: async (e: string) => {
		deleteTerakhir(e);
		return true;
	},
}));

vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () => registry,
	findTenant: async (id: string) =>
		registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
}));

const { GET, PATCH, DELETE } = await import("@/app/api/v1/users/route");

const patchReq = (body: unknown) =>
	new Request("https://x.test/api/v1/users", {
		method: "PATCH",
		body: JSON.stringify(body),
	});

const deleteReq = (body: unknown) =>
	new Request("https://x.test/api/v1/users", {
		method: "DELETE",
		body: JSON.stringify(body),
	});

const emails = (body: { data: { users: { email: string }[] } }) =>
	body.data.users.map((u) => u.email);

describe("GET /api/v1/users — jangkauan", () => {
	it("pengelola (tanpa id_rt) lihat semua akun + daftar RT", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const body = await (await GET()).json();
		expect(body.data.users).toHaveLength(users.length);
		expect(body.data.rt).toHaveLength(2);
	});

	it("superadmin RT hanya lihat akun RT-nya + daftar RT kosong", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		const body = await (await GET()).json();
		expect(emails(body)).toEqual([
			"ketua05@x.test",
			"sekretaris05@x.test",
			"warga-aktif@x.test",
			"baru@x.test",
			"warga-nonaktif@x.test",
		]);
		expect(body.data.rt).toHaveLength(0); // tak boleh memindah RT
	});

	it("pendaftar tanpa RT tidak terlihat pengurus RT mana pun (§5.4/A1)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		const body = await (await GET()).json();
		// Dulu `dalamJangkauan` mengirim id_rt kosong ke SEMUA pengurus RT,
		// padahal antrean /pendaftar menyaringnya ketat — Ketua RT bisa
		// memutuskan orang yang tak pernah muncul di antreannya.
		expect(emails(body)).not.toContain("tanpa-rt@x.test");
	});

	it("ketua RT boleh membuka halaman akun RT-nya (§5.2)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		const res = await GET();
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(emails(body)).toContain("baru@x.test");
		expect(emails(body)).not.toContain("baru06@x.test");
		expect(emails(body)).not.toContain("tanpa-rt@x.test");
	});

	it("warga dan akun non-aktif → 403 dengan pesan", async () => {
		sesi = { email: "warga@x.test", role: "warga", idRt: "rt05" };
		const res = await GET();
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("BUKAN_KEWENANGAN");

		// Ketua yang akunnya belum disetujui tidak berwenang apa pun.
		sesi = {
			email: "ketua05@x.test",
			role: "ketua",
			idRt: "rt05",
			status: "pending",
		};
		expect((await GET()).status).toBe(403);
	});
});

describe("PATCH /api/v1/users — ketua RT: hanya status pendaftar warga RT-nya", () => {
	it("boleh menyetujui pendaftar warga RT-nya", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "baru@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith("baru@x.test", {
			status: "aktif",
		});
	});

	it("tidak boleh mengangkat superadmin (eskalasi peran)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "baru@x.test", role: "superadmin" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("PERAN_DILARANG");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("tidak boleh mengangkat Ketua (satu Ketua per RT)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(patchReq({ email: "baru@x.test", role: "ketua" }));
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("PERAN_DILARANG");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("BOLEH mengangkat warga jadi sekretaris", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "warga-aktif@x.test", role: "sekretaris" }),
		);
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith("warga-aktif@x.test", {
			role: "sekretaris",
		});
	});

	it("BOLEH menurunkan sekretaris jadi warga lagi (tak satu arah)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "sekretaris05@x.test", role: "warga" }),
		);
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith("sekretaris05@x.test", {
			role: "warga",
		});
	});

	it("SEKRETARIS tidak boleh mengubah peran", async () => {
		sesi = { email: "sekretaris05@x.test", role: "sekretaris", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "warga-aktif@x.test", role: "sekretaris" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("BUKAN_KEWENANGAN");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("SEKRETARIS boleh menonaktifkan warga RT-nya", async () => {
		sesi = { email: "sekretaris05@x.test", role: "sekretaris", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "warga-aktif@x.test", status: "nonaktif" }),
		);
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith("warga-aktif@x.test", {
			status: "nonaktif",
		});
	});

	it("tidak boleh memindah akun ke RT lain", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(patchReq({ email: "baru@x.test", idRt: "rt06" }));
		expect(res.status).toBe(403);
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("akun RT lain → 403, tidak ada yang ditulis", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "baru06@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(403);
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("status ke akun pengurus → 403 TARGET_PENGURUS (bukan warga)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		// Akun pengurus tetap milik superadmin: Ketua yang membekukan
		// Sekretarisnya sendiri meninggalkan RT tanpa pengurus, dan tak ada
		// jalur pemulihan dari dalam RT.
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "sekretaris05@x.test", status: "nonaktif" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("TARGET_PENGURUS");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("`ditolak` untuk warga AKTIF → 403 (pakai nonaktif, bukan ditolak)", async () => {
		// Warga aktif yang dibekukan dengan `ditolak` akan melihat "pendaftaranmu
		// ditolak" padahal ia sudah lama jadi warga. Tabel transisi menolaknya.
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "warga-aktif@x.test", status: "ditolak" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("STATUS_TIDAK_VALID");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("warga nonaktif bisa diaktifkan lagi", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "warga-nonaktif@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith("warga-nonaktif@x.test", {
			status: "aktif",
		});
	});

	it("tidak bisa menonaktifkan akun sendiri (SELF_LOCKOUT)", async () => {
		// Ketua yang membekukan akunnya sendiri → RT tanpa pengurus.
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "ketua05@x.test", status: "nonaktif" }),
		);
		expect(res.status).toBe(403);
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("pendaftar tanpa RT → 403 meski id-nya cocok-cocokan", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "tanpa-rt@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(403);
		expect(patchTerakhir).not.toHaveBeenCalled();
	});
});

describe("PATCH /api/v1/users — jangkauan superadmin", () => {
	it("superadmin RT tak bisa mengubah akun RT lain", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		const res = await PATCH(
			patchReq({ email: "ketua06@x.test", status: "ditolak" }),
		);
		expect(res.status).toBe(403);
	});

	it("superadmin RT tak bisa melempar akun ke RT lain", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		const res = await PATCH(patchReq({ email: "baru@x.test", idRt: "rt06" }));
		expect(res.status).toBe(403);
	});

	it("pengelola boleh menetapkan RT pendaftar", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(patchReq({ email: "baru@x.test", idRt: "rt06" }));
		expect(res.status).toBe(200);
		expect(patchTerakhir).toHaveBeenCalledWith(
			"baru@x.test",
			expect.objectContaining({ idRt: "rt06" }),
		);
	});

	it("id_rt di luar registry ditolak 422", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(patchReq({ email: "baru@x.test", idRt: "rt99" }));
		expect(res.status).toBe(422);
		expect((await res.json()).error.code).toBe("RT_TIDAK_DIKENAL");
	});

	it("superadmin tak bisa menurunkan dirinya sendiri", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(
			patchReq({ email: "pengelola@x.test", role: "warga" }),
		);
		expect(res.status).toBe(400);
	});

	it("superadmin non-aktif tidak boleh mengangkat dirinya sendiri", async () => {
		sesi = {
			email: "pengelola@x.test",
			role: "superadmin",
			idRt: null,
			status: "ditolak",
		};
		expect(
			(await PATCH(patchReq({ email: "baru@x.test", role: "ketua" }))).status,
		).toBe(403);
	});
});

describe("PATCH /api/v1/users — respons memuat daftar terbaru", () => {
	it("pengelola: daftar yang dikembalikan versi SEGAR, bukan cache 60 s", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await PATCH(patchReq({ email: "baru@x.test", idRt: "rt06" }));
		expect(res.status).toBe(200);

		const body = await res.json();
		// `users` (cache) masih memuat pendaftar; yang dikirim harus versi segar.
		expect(body.data.users).toEqual(USERS_SEGAR);
		expect(body.data.users).toHaveLength(3);
	});

	it("pengurus RT: daftar segar tetap difilter ke jangkauannya", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		const res = await PATCH(
			patchReq({ email: "baru@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(200);

		const body = await res.json();
		// Dari daftar SEGAR, tetap disaring: RT lain tidak boleh muncul.
		expect(emails(body)).toContain("ketua05@x.test");
		expect(emails(body)).not.toContain("ketua06@x.test");
		// Pengurus RT tak boleh memindah akun → pemilih RT tidak dikirim.
		expect(body.data.rt).toHaveLength(0);
	});

	it("superadmin RT tak bisa menyentuh akun tanpa RT (§5.4/A1)", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		// Dulu `dalamJangkauan` menganggap id_rt kosong boleh diubah SEMUA
		// pengurus RT. Sekarang hanya pengelola aplikasi yang boleh.
		const res = await PATCH(patchReq({ email: "tanpa-rt@x.test" }));
		expect(res.status).toBe(403);
	});
});

describe("DELETE /api/v1/users — pengelola & pengurus RT", () => {
	it("pengelola: daftar segar ikut dikirim setelah hapus", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await DELETE(deleteReq({ email: "baru@x.test" }));
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.users).toEqual(USERS_SEGAR);
		// Akun yang dihapus tidak boleh ada lagi di daftar yang dikembalikan.
		expect(emails(body)).not.toContain("baru@x.test");
	});

	it("tidak bisa menghapus akun sendiri → 400", async () => {
		sesi = { email: "pengelola@x.test", role: "superadmin", idRt: null };
		const res = await DELETE(deleteReq({ email: "pengelola@x.test" }));
		expect(res.status).toBe(400);
		expect((await res.json()).error.code).toBe("SELF_DELETE");
	});

	it("ketua RT BOLEH menghapus warga RT-nya", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		deleteTerakhir.mockClear();
		const res = await DELETE(deleteReq({ email: "baru@x.test" }));
		expect(res.status).toBe(200);
		expect(deleteTerakhir).toHaveBeenCalledWith("baru@x.test");
	});

	it("sekretaris RT BOLEH menghapus warga RT-nya", async () => {
		sesi = { email: "sekretaris05@x.test", role: "sekretaris", idRt: "rt05" };
		deleteTerakhir.mockClear();
		const res = await DELETE(deleteReq({ email: "baru@x.test" }));
		expect(res.status).toBe(200);
		expect(deleteTerakhir).toHaveBeenCalledWith("baru@x.test");
	});

	it("ketua RT TIDAK boleh menghapus warga RT lain", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		deleteTerakhir.mockClear();
		const res = await DELETE(deleteReq({ email: "baru06@x.test" }));
		expect(res.status).toBe(403);
		expect(deleteTerakhir).not.toHaveBeenCalled();
	});

	it("ketua RT TIDAK boleh menghapus akun pengurus", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: "rt05" };
		deleteTerakhir.mockClear();
		const res = await DELETE(deleteReq({ email: "sekretaris05@x.test" }));
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("TARGET_PENGURUS");
		expect(deleteTerakhir).not.toHaveBeenCalled();
	});

	it("tanpa id_rt → 403 (bukan jangkauan global)", async () => {
		sesi = { email: "ketua05@x.test", role: "ketua", idRt: null };
		deleteTerakhir.mockClear();
		const res = await DELETE(deleteReq({ email: "baru@x.test" }));
		expect(res.status).toBe(403);
		expect(deleteTerakhir).not.toHaveBeenCalled();
	});
});

describe("PATCH/GET /api/v1/users — pengurus tanpa id_rt = jangkauan global", () => {
	/*
	 * REGRESI (review 13 Sep). `dalamJangkauan()` membalik `!aktorIdRt` jadi
	 * `true` — benar untuk pengelola aplikasi, FATAL untuk Ketua yang id_rt-nya
	 * kosong (superadmin mengangkatnya tanpa memilih RT; `idRt` opsional di
	 * patchSchema). Tanpa guard, ia melihat SEMUA akun dan bisa memutuskan
	 * pendaftar RT lain — persis lubang §5.4/A1 lewat pintu aktor, bukan target.
	 */
	it("GET → 403 RT_BELUM_DIPILIH, bukan daftar semua RT", async () => {
		sesi = { email: "ketua-tanpa-rt@x.test", role: "ketua", idRt: null };
		const res = await GET();
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RT_BELUM_DIPILIH");
	});

	it("PATCH → 403 RT_BELUM_DIPILIH, tidak ada yang ditulis", async () => {
		sesi = { email: "ketua-tanpa-rt@x.test", role: "ketua", idRt: null };
		patchTerakhir.mockClear();
		const res = await PATCH(
			patchReq({ email: "baru06@x.test", status: "aktif" }),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RT_BELUM_DIPILIH");
		expect(patchTerakhir).not.toHaveBeenCalled();
	});

	it("superadmin ber-id_rt tetap boleh (punya jangkauan RT-nya)", async () => {
		sesi = { email: "ketua05@x.test", role: "superadmin", idRt: "rt05" };
		expect((await GET()).status).toBe(200);
	});
});
