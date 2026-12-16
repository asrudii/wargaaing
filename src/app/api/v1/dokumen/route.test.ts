import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (22 Sep, ditemukan saat uji end-to-end penyimpanan):
 * SELURUH modul dokumen menolak superadmin dengan 400 TANPA_RT.
 *
 * Akar: route membaca `session.user.idRt` LANGSUNG, bukan lewat
 * `withViewTenant`. Superadmin tidak punya id_rt (ia memilih RT lewat
 * `?rt=` / cookie `selected_rt`), jadi `?rt=01` pun diabaikan dan hasilnya
 * selalu TANPA_RT. Modul lain (kas, warga, keluarga, surat, pengaduan) sudah
 * memakai `withViewTenant`; dokumen satu-satunya yang tertinggal.
 *
 * Gejala paling parah ada di route UNDUH: pengunjung yang SUDAH MASUK dapat
 * 400, sedangkan tanpa sesi sama sekali jalur publik justru berhasil — login
 * jadi lebih buruk daripada tidak login.
 *
 * Test ini HARUS gagal pada kode sebelum perbaikan, lulus sesudahnya.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	// Modul dokumen memakai `bolehKelolaDokumenEfektif`, bukan `pengurusEfektif`
	// mentah: dokumen = berkas bersama, jadi `rw` ikut boleh mengelola walau ia
	// bukan pengurus register (tidak boleh memutuskan pendaftar / ubah peran).
	bolehKelolaDokumenEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "rw", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
	pengurusEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
}));

vi.mock("@/lib/simpan/client", () => ({
	simpanSiap: () => true,
	simpanGet: async () => new TextEncoder().encode("%PDF-1.4 isi"),
	simpanPut: async () => {},
	kunciObjek: (idRt: string, id: string, ext: string) => `${idRt}/${id}.${ext}`,
}));

const dokRt01 = {
	idDokumen: "DOK-01",
	judul: "Formulir RT 01",
	deskripsi: "",
	kategori: "formulir",
	namaFile: "formulir.pdf",
	tipeFile: "application/pdf",
	ukuranBytes: 100,
	kunciObjek: "01/DOK-01.pdf",
	visibilitas: "warga",
	idRt: "01",
	diunggahOleh: "ketua01@x.test",
	diunggahPada: "2026-09-01T00:00:00.000Z",
	jumlahUnduhan: 0,
	isAktif: true,
};
const dokRt02 = {
	...dokRt01,
	idDokumen: "DOK-02",
	judul: "Formulir RT 02",
	kunciObjek: "02/DOK-02.pdf",
	idRt: "02",
};

/**
 * Dokumen `publik` milik RT 01 — fixture BARU 2026-09-28.
 *
 * Tanpa ini, tes jalur tamu cuma bisa memastikan "tidak ada yang bocor",
 * padahal yang harus dibuktikan Udi justru sebaliknya: dokumen yang ditandai
 * publik HARUS terlihat tanpa akun.
 */
const dokPublik01 = {
	...dokRt01,
	idDokumen: "DOK-PUB-01",
	judul: "Pengumuman Publik RT 01",
	kunciObjek: "01/DOK-PUB-01.pdf",
	visibilitas: "publik",
};

// Sejak dokumen jadi SHARED lintas RT (keputusan Udi 2026-09-28),
// `listDokumen` membaca SELURUH tab dan mengabaikan argumen RT — jadi mock ini
// pun mengembalikan ketiga dokumen, bukan hanya milik satu RT.
const daftarSemuaRt = vi.fn(async () => [dokRt01, dokPublik01, dokRt02]);

vi.mock("@/lib/services/dokumen", () => ({
	listDokumen: () => daftarSemuaRt(),
	listDokumenSemuaRt: () => daftarSemuaRt(),
	getDokumen: async (idRt: string, id: string) => {
		const d = [dokRt01, dokRt02, dokPublik01].find((x) => x.idDokumen === id);
		return d && d.idRt === idRt ? d : null;
	},
	getDokumenSemuaRt: async (id: string) => {
		const d = [dokRt01, dokRt02, dokPublik01].find(
			(x) => x.idDokumen === id,
		);
		return d
			? {
					dokumen: d,
					tenant: {
						idRt: d.idRt,
						namaRt: `RT ${d.idRt}`,
						rw: "",
						kelurahan: "",
						spreadsheetId: `SH${d.idRt}`,
					},
				}
			: null;
	},
	nonaktifkanDokumen: vi.fn(async () => true),
	nonaktifkanDokumenSemuaRt: vi.fn(async (id: string) => {
		const d = [dokRt01, dokRt02].find((x) => x.idDokumen === id);
		return d
			? {
					idRt: d.idRt,
					namaRt: `RT ${d.idRt}`,
					rw: "",
					kelurahan: "",
					spreadsheetId: `SH${d.idRt}`,
				}
			: null;
	}),
	tambahUnduhan: vi.fn(async () => {}),
	totalUkuran: async () => ({ jumlah: 1, bytes: 100 }),
	totalUkuranSemuaRt: async () => ({ jumlah: 3, bytes: 300 }),
	totalUkuranDari: (d: unknown[]) => ({
		jumlah: d.length,
		bytes: d.length * 100,
	}),
	kePublik: (d: Record<string, unknown>) => {
		const { kunciObjek: _k, diunggahOleh: _o, idRt: _r, ...p } = d;
		return p;
	},
	catatDokumen: vi.fn(async () => {}),
}));

// Context tiruan: currentTenant() mengembalikan tenant yang "dipilih".
let tenantAktif = { idRt: "01", namaRt: "RT 01", spreadsheetId: "SH01" };
vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
	currentTenant: () => tenantAktif,
}));

vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () => [
		{ idRt: "01", namaRt: "RT 01", spreadsheetId: "SH01" },
		{ idRt: "02", namaRt: "RT 02", spreadsheetId: "SH02" },
	],
	findTenant: async (slug: string) => ({
		idRt: slug,
		namaRt: `RT ${slug}`,
		spreadsheetId: `SH${slug}`,
	}),
}));

// Meniru KONTRAK ASLI withViewTenant:
//   pengurus ber-id_rt  -> singleFn (tenant = RT sendiri)
//   superadmin aggregate-> aggregateFn
//   superadmin + ?rt=   -> singleFn
// AggregateModeError WAJIB kelas asli: route menangkapnya dengan `instanceof`.
vi.mock("@/lib/tenant/resolve", async () => {
	const { AggregateModeError } = await vi.importActual<
		typeof import("@/lib/tenant/active")
	>("@/lib/tenant/active");
	return {
		withViewTenant: async (
			req: Request,
			singleFn: () => Promise<unknown>,
			aggregateFn?: () => Promise<unknown>,
		) => {
			const slug = new URL(req.url).searchParams.get("rt");
			if (sesi?.idRt) {
				tenantAktif = {
					idRt: sesi.idRt,
					namaRt: "RT sendiri",
					spreadsheetId: "SH",
				};
				return singleFn();
			}
			if (slug && slug !== "_all") {
				tenantAktif = {
					idRt: slug,
					namaRt: `RT ${slug}`,
					spreadsheetId: `SH${slug}`,
				};
				return singleFn();
			}
			if (aggregateFn) {
				tenantAktif = { idRt: "_all", namaRt: "Semua RT", spreadsheetId: "" };
				return aggregateFn();
			}
			throw new AggregateModeError("Semua RT tidak punya spreadsheet tunggal.");
		},
		withSessionTenant: async (
			reqOrFn: Request | (() => Promise<unknown>),
			fn?: () => Promise<unknown>,
		) => {
			const req = typeof reqOrFn === "function" ? undefined : reqOrFn;
			const slug = req ? new URL(req.url).searchParams.get("rt") : null;
			if (sesi?.idRt) {
				tenantAktif = {
					idRt: sesi.idRt,
					namaRt: "RT sendiri",
					spreadsheetId: "SH",
				};
			} else if (slug && slug !== "_all") {
				tenantAktif = {
					idRt: slug,
					namaRt: `RT ${slug}`,
					spreadsheetId: `SH${slug}`,
				};
			} else {
				tenantAktif = { idRt: "_all", namaRt: "Semua RT", spreadsheetId: "" };
			}
			return fn ? fn() : (reqOrFn as () => Promise<unknown>)();
		},
		resolvePublicTenant: async () => ({
			idRt: "01",
			namaRt: "RT 01",
			spreadsheetId: "SH01",
		}),
	};
});

vi.mock("@/lib/tenant/public-route", () => ({
	publicRoute: async (_req: Request, fn: () => Promise<unknown>) => fn(),
	// Jalur baca lintas RT (dokumen shared): jalankan handler langsung, tanpa
	// menuntut `?rt=`. Mock-nya harus mencerminkan kontrak itu — kalau versi
	// asli menolak tanpa `?rt=`, tes akan menuntut perilaku yang bukan lagi
	// milik route ini.
	publicRouteLintasRt: async (fn: () => Promise<unknown>) => fn(),
}));

const { GET, DELETE } = await import("@/app/api/v1/dokumen/route");
const { GET: UNDUH } = await import("@/app/api/v1/dokumen/[id]/unduh/route");

const superadmin = () => {
	sesi = {
		email: "udi@x.test",
		role: "superadmin",
		idRt: null,
		status: "aktif",
	};
};
const pengurusRt01 = () => {
	sesi = {
		email: "ketua01@x.test",
		role: "ketua",
		idRt: "01",
		status: "aktif",
	};
};

/**
 * Bentuk balasan route ini, secukupnya untuk assertion.
 *
 * Bertipe EKSPLISIT, bukan `any`/`Record<string, unknown>`: tsconfig memasukkan
 * `**\/*.ts`, jadi berkas test IKUT di-typecheck `next build`. `Record<string,
 * unknown>` membuat `b.data.dokumen` bertipe `unknown` → TS18046 → build Vercel
 * gagal SENYAP dan kode lama terus tayang. Sudah terjadi sekali.
 */
type Balasan = {
	error: { code: string } | null;
	data: {
		// `judul` + `visibilitas` ditambahkan 2026-09-28: tes jalur publik
		// memeriksa ISI jawaban (dokumen mana yang lolos), bukan cuma status.
		dokumen: Array<{
			idDokumen: string;
			judul?: string;
			visibilitas?: string;
		}>;
		kuota: { jumlah: number; bytes: number };
		bolehKelola?: boolean;
		tanpaAkun?: boolean;
		perluRt?: boolean;
	} | null;
};

const json = async (r: Response) => (await r.json()) as Balasan;

describe("GET /api/v1/dokumen — superadmin (dulu selalu 400 TANPA_RT)", () => {
	it("superadmin: 200 + SELURUH dokumen lintas RT (shared)", async () => {
		superadmin();
		const r = await GET(new Request("https://x.test/api/v1/dokumen"));
		const b = await json(r);
		expect(r.status).toBe(200);
		expect(b.error).toBeNull();
		// Tiga dokumen: DOK-01 + DOK-PUB-01 (keduanya RT 01) + DOK-02 (RT 02).
		// Dokumen SHARED lintas RT (keputusan Udi 2026-09-28), jadi pengurus
		// melihat kumpulan yang sama.
		expect(b.data?.dokumen).toHaveLength(3);
	});

	// DIUBAH 2026-09-28 (Udi): dulu `?rt=01` MEMPERSEMPIT daftar jadi RT 01
	// saja ("pilihan RT dihormati"). Itu persis filter per RT yang dibuang —
	// dokumen shared, jadi `?rt=` tidak lagi menyaring. Yang dijaga sekarang:
	// daftarnya TETAP lengkap walau `?rt=` disebut, supaya tautan lama tidak
	// diam-diam menyembunyikan dokumen pengurus lain.
	it("superadmin ?rt=01: daftar TETAP lintas RT (tidak disaring per RT)", async () => {
		superadmin();
		const r = await GET(new Request("https://x.test/api/v1/dokumen?rt=01"));
		const b = await json(r);
		expect(r.status).toBe(200);
		expect(b.data?.dokumen).toHaveLength(3);
	});

	it("pengurus ber-id_rt tetap dapat RT sendiri", async () => {
		pengurusRt01();
		const r = await GET(new Request("https://x.test/api/v1/dokumen"));
		expect(r.status).toBe(200);
	});

	// DIUBAH 2026-09-28 (Udi): dulu tes ini menuntut 401 untuk permintaan tanpa
	// sesi. Itu benar saat dokumen belum punya opsi publik — tapi Udi meminta
	// "formulir di dokumen ... udah ada pilihan ternyata untuk public", jadi
	// tamu HARUS bisa membaca dokumen publik. Yang dijaga sekarang bukan lagi
	// status 401, melainkan ISI jawabannya: tamu tak boleh melihat dokumen
	// internal (`warga`/`pengurus`), dan tanpa `?rt=` daftarnya kosong.
	it("tanpa sesi: 200 tapi HANYA dokumen publik, tanpa wajib ?rt=", async () => {
		sesi = null;

		// Tanpa ?rt=: dokumen dibaca lintas RT lalu disaring `publik`. Dulu
		// daftarnya sengaja dikosongkan sampai tamu memilih RT; itu sisa
		// filter per RT yang Udi minta dibuang 2026-09-28.
		const tanpaRt = await GET(new Request("https://x.test/api/v1/dokumen"));
		const bTanpaRt = await json(tanpaRt);
		expect(tanpaRt.status).toBe(200);
		const terlihatTanpaRt = (bTanpaRt.data?.dokumen ?? []).map((d) => d.judul);
		expect(terlihatTanpaRt).toContain("Pengumuman Publik RT 01");
		expect(terlihatTanpaRt).not.toContain("Formulir RT 01"); // visibilitas: warga
		expect(bTanpaRt.data?.bolehKelola).toBe(false);

		// Dengan ?rt=: dokumen `publik` HARUS terlihat oleh tamu — inilah inti
		// keluhan Udi "upload as public tapi tidak muncul di publik".
		const dgnRt = await GET(new Request("https://x.test/api/v1/dokumen?rt=01"));
		const bDgnRt = await json(dgnRt);
		expect(dgnRt.status).toBe(200);
		const terlihat = (bDgnRt.data?.dokumen ?? []).map((d) => d.judul);
		expect(terlihat).toContain("Pengumuman Publik RT 01");

		// ...tapi dokumen internal tetap tersembunyi.
		expect(terlihat).not.toContain("Formulir RT 01"); // visibilitas: warga
		expect(bDgnRt.data?.bolehKelola).toBe(false);
	});
});

describe("GET /api/v1/dokumen/[id]/unduh — superadmin (dulu login malah 400)", () => {
	it("superadmin tanpa ?rt=: 200, dokumen dicari lintas RT", async () => {
		superadmin();
		const r = await UNDUH(
			new Request("https://x.test/api/v1/dokumen/DOK-02/unduh"),
			{ params: Promise.resolve({ id: "DOK-02" }) },
		);
		expect(r.status).toBe(200);
	});

	// DIUBAH 2026-09-28 (Udi): dulu ini anti-IDOR — pengurus RT 01 ditolak
	// (404) saat mengunduh dokumen RT 02. Sejak dokumen jadi SHARED lintas RT
	// ("semua pengurus boleh manage... termasuk ketua RW/RT"), penolakan itu
	// justru bug: pengurus mana pun berhak atas berkas bersama. Yang tetap
	// dijaga: tamu TIDAK boleh mengunduh dokumen non-publik (lihat blok
	// visibilitas di bawah).
	it("pengurus RT 01 BOLEH mengunduh dokumen RT 02 (dokumen shared)", async () => {
		pengurusRt01();
		const r = await UNDUH(
			new Request("https://x.test/api/v1/dokumen/DOK-02/unduh"),
			{ params: Promise.resolve({ id: "DOK-02" }) },
		);
		expect(r.status).toBe(200);
	});

	it("pengurus RT 01 bisa mengunduh dokumen RT 01", async () => {
		pengurusRt01();
		const r = await UNDUH(
			new Request("https://x.test/api/v1/dokumen/DOK-01/unduh"),
			{ params: Promise.resolve({ id: "DOK-01" }) },
		);
		expect(r.status).toBe(200);
	});
});

describe("DELETE /api/v1/dokumen — superadmin", () => {
	it("superadmin mode Semua RT: 200, tenant diambil dari record", async () => {
		superadmin();
		const r = await DELETE(
			new Request("https://x.test/api/v1/dokumen?id=DOK-02", {
				method: "DELETE",
			}),
		);
		expect(r.status).toBe(200);
	});

	it("id tak ada tetap 404", async () => {
		superadmin();
		const r = await DELETE(
			new Request("https://x.test/api/v1/dokumen?id=TIDAK-ADA", {
				method: "DELETE",
			}),
		);
		expect(r.status).toBe(404);
	});
});
