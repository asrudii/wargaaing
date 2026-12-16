import { describe, expect, it, vi } from "vitest";

/**
 * Kontrak: POST /api/v1/keluarga harus mengembalikan daftar KK TERBARU.
 *
 * `GET /keluarga` membaca `listKeluarga()` → `cached("keluarga", ...)`, snapshot
 * variabel module yang tiap instance serverless miliki sendiri. POST dulu hanya
 * membalas satu row, jadi KK pendaftar baru tidak muncul di daftar sampai
 * halaman di-reload (laporan 12 Sep, jalur create).
 *
 * Mock sengaja membuat daftar cached ≠ daftar segar: KK baru hanya ada di versi
 * segar, jadi route yang balik memakai `listKeluarga()` (cached) akan gagal.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const CACHED = [{ id_keluarga: "K1", no_kk: "3201010101010001" }];
const SEGAR = [
	{ id_keluarga: "K1", no_kk: "3201010101010001" },
	{ id_keluarga: "K2", no_kk: "3201010101010002" },
];

const createMock = vi.fn(async () => ({
	id_keluarga: "K2",
	status_verifikasi: "MENUNGGU",
}));
const freshMock = vi.fn(async () => SEGAR);

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

// Partial mock: `pengurusEfektif` ASLI dipakai, jadi test di bawah benar-benar
// menguji semantik "peran + status", bukan tiruannya.
vi.mock("@/lib/auth/roles", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/auth/roles")>()),
}));

vi.mock("@/lib/services/keluarga", async () => {
	const asli = await vi.importActual<typeof import("@/lib/services/keluarga")>(
		"@/lib/services/keluarga",
	);
	return {
		...asli,
		createKeluarga: createMock,
		listKeluargaFresh: freshMock,
		listKeluarga: vi.fn(async () => CACHED),
	};
});

vi.mock("@/lib/tenant/resolve", () => ({
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
	withViewTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
}));

const { GET, POST } = await import("@/app/api/v1/keluarga/route");

/** Body yang lolos `keluargaCreateSchema` — field wajibnya banyak. */
const ANGGOTA = {
	nik: "3201010101010002",
	nama_lengkap: "Kepala Keluarga",
	jenis_kelamin: "Laki-laki",
	tempat_lahir: "Bandung",
	tanggal_lahir: "1990-01-01",
	agama: "Islam",
	pendidikan_terakhir: "SLTA/Sederajat",
	jenis_pekerjaan: "Karyawan",
	status_perkawinan: "Kawin Tercatat",
	status_hubungan_dalam_keluarga: "Kepala Keluarga",
	nama_ayah: "Ayah",
	nama_ibu: "Ibu",
};

const BODY = {
	no_kk: "3201010101010002",
	alamat: "Kp. Cikalong No. 12",
	status_kepemilikan_rumah: "Milik Sendiri",
	consent_pdp: true,
	anggota: [ANGGOTA],
};

describe("POST /api/v1/keluarga — balikin daftar KK terbaru", () => {
	it("respons memuat row + daftar SEGAR", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			status: "aktif",
		};
		freshMock.mockClear();

		const res = await POST(
			new Request("https://x.test/api/v1/keluarga?rt=01", {
				method: "POST",
				body: JSON.stringify(BODY),
			}),
		);
		expect(res.status).toBe(201);

		const body = await res.json();
		expect(body.data.row).toMatchObject({ id_keluarga: "K2" });
		expect(body.data.daftar).toEqual(SEGAR);
		expect(freshMock).toHaveBeenCalled();
	});

	it("KK baru sudah ada di daftar, versi cached belum", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			status: "aktif",
		};
		const body = await (
			await POST(
				new Request("https://x.test/api/v1/keluarga?rt=01", {
					method: "POST",
					body: JSON.stringify(BODY),
				}),
			)
		).json();

		expect(CACHED.some((k) => k.id_keluarga === "K2")).toBe(false);
		expect(
			body.data.daftar.some(
				(k: { id_keluarga: string }) => k.id_keluarga === "K2",
			),
		).toBe(true);
	});

	it("payload tidak valid → 422, tidak menulis", async () => {
		sesi = {
			email: "ketua01@x.test",
			role: "ketua",
			idRt: "01",
			status: "aktif",
		};
		createMock.mockClear();
		const res = await POST(
			new Request("https://x.test/api/v1/keluarga?rt=01", {
				method: "POST",
				body: JSON.stringify({ no_kk: "" }),
			}),
		);
		expect(res.status).toBe(422);
		expect(createMock).not.toHaveBeenCalled();
	});
});

describe("akun pengurus yang belum disetujui tidak berwenang", () => {
	it("GET → 403 dengan pesan, bukan 401 atau daftar kosong", async () => {
		// Kasus nyata: warga mendaftar dengan peran ketua, akunnya masih
		// `pending`. Sebelum guard status, ia bisa membaca seluruh register.
		sesi = {
			email: "ketua-baru@x.test",
			role: "ketua",
			idRt: "01",
			status: "pending",
		};
		const res = await GET(new Request("https://x.test/api/v1/keluarga?rt=01"));
		expect(res.status).toBe(403);
		const body = await res.json();
		expect(body.error.message).toContain("belum disetujui");
	});

	it("POST juga ditolak sebelum akun disetujui", async () => {
		sesi = {
			email: "ketua-baru@x.test",
			role: "ketua",
			idRt: "01",
			status: "pending",
		};
		createMock.mockClear();
		const res = await POST(
			new Request("https://x.test/api/v1/keluarga?rt=01", {
				method: "POST",
				body: JSON.stringify(BODY),
			}),
		);
		expect(res.status).toBe(403);
		expect(createMock).not.toHaveBeenCalled();
	});
});
