import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Cakupan akun untuk pengurus RW (PRD Role RW §5.4, §9).
 *
 * Lubang yang dijaga di sini: `rw` tak punya `id_rt`, dan `dalamJangkauan`
 * membaca `id_rt` KOSONG sebagai "pengelola aplikasi" → "lihat semua RT".
 * Jadi akun RW yang cakupannya tak dihitung akan melihat akun SELURUH RW,
 * bukan wilayahnya.
 *
 * Fixture punya dua RW di kelurahan yang sama supaya "semua RT" dan "wilayah
 * RW" menghasilkan jawaban berbeda — fixture satu-RW akan meloloskan
 * implementasi yang bocor.
 */
const registry = [
	{
		idRt: "01",
		namaRt: "RT 01",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "S1",
	},
	{
		idRt: "02",
		namaRt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "S2",
	},
	{
		idRt: "05",
		namaRt: "RT 05",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "S5",
	},
	{
		idRt: "03",
		namaRt: "RT 03",
		rw: "04",
		kelurahan: "Cikalong",
		spreadsheetId: "S3",
	},
];

const users = [
	{
		email: "rw03@x.test",
		nama: "Pengurus RW 03",
		role: "rw",
		status: "aktif",
		idRt: null as string | null,
	},
	{
		email: "warga01@x.test",
		nama: "Warga RT 01",
		role: "warga",
		status: "aktif",
		idRt: "01",
	},
	{
		email: "warga02@x.test",
		nama: "Warga RT 02",
		role: "warga",
		status: "aktif",
		idRt: "02",
	},
	{
		email: "warga03@x.test",
		nama: "Warga RW 04",
		role: "warga",
		status: "aktif",
		idRt: "03",
	},
];

let sesi: { user: Record<string, unknown> } | null = null;

vi.mock("@/lib/auth", () => ({ auth: async () => sesi }));
vi.mock("@/lib/sheets/users", () => ({
	listUsers: async () => users,
	listUsersFresh: async () => users,
	deleteUser: async () => {},
	getRawByEmail: async () => null,
	setUserAccount: async () => {},
}));
vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () => registry,
	findTenant: async (id: string) =>
		registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
}));
vi.mock("@/lib/tenant/rw", async (asal) => {
	const nyata = await asal<typeof import("@/lib/tenant/rw")>();
	return { ...nyata, rwAkunSesi: () => "03" };
});
vi.mock("@/lib/cache", async (asal) => {
	const nyata = await asal<typeof import("@/lib/cache")>();
	return { ...nyata, cached: async (_k: string, fn: () => unknown) => fn() };
});

const { GET } = await import("@/app/api/v1/users/route");

function sebagai(user: Record<string, unknown>) {
	sesi = { user };
}

beforeEach(() => {
	sesi = null;
});

describe("GET /api/v1/users — pengurus RW melihat wilayahnya saja", () => {
	it("hanya akun RT 01, 02, 05 — RT 03 (RW 04) tak terlihat", async () => {
		sebagai({
			email: "rw03@x.test",
			role: "rw",
			status: "aktif",
			idRt: null,
		});
		const res = await GET();
		const data = (await res.json()).data as {
			users: { email: string }[];
		};
		const email = data.users.map((u) => u.email).sort();
		expect(email).toEqual(["rw03@x.test", "warga01@x.test", "warga02@x.test"]);
		expect(email).not.toContain("warga03@x.test");
	});

	it("tak pernah membawa SELURUH registry sebagai daftar pemilih RT", async () => {
		// Daftar `rt` adalah pemilih pemindahan akun antar-RT — hak pengelola
		// aplikasi. RW tak boleh menerimanya, bukan cuma tak merendernya.
		sebagai({
			email: "rw03@x.test",
			role: "rw",
			status: "aktif",
			idRt: null,
		});
		const data = (await (await GET()).json()).data as { rt: unknown[] };
		expect(data.rt).toEqual([]);
	});

	it("akun RW non-aktif → 403 (aturan peran-efektif, §9 no.9)", async () => {
		sebagai({
			email: "rw03@x.test",
			role: "rw",
			status: "pending",
			idRt: null,
		});
		const res = await GET();
		expect(res.status).toBe(403);
	});

	it("warga tetap 403", async () => {
		sebagai({
			email: "warga01@x.test",
			role: "warga",
			status: "aktif",
			idRt: "01",
		});
		expect((await GET()).status).toBe(403);
	});

	it("ketua tetap melihat akun RT-nya saja (regresi)", async () => {
		sebagai({
			email: "ketua01@x.test",
			role: "ketua",
			status: "aktif",
			idRt: "01",
		});
		const data = (await (await GET()).json()).data as {
			users: { email: string }[];
		};
		expect(data.users.map((u) => u.email)).toEqual(["warga01@x.test"]);
	});
});
