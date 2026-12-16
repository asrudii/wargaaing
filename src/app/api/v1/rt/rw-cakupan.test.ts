import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Daftar RT untuk pengurus RW (PRD Role RW §7, §9 no.2/5/6).
 *
 * Lubang: `GET /api/v1/rt` dulu `role === "superadmin"`. Begitu dibuka untuk
 * `rw` dengan cara mengganti pemeriksaannya jadi "bukan warga", POST dan
 * PATCH ikut terbuka dan RW bisa MENDAFTARKAN serta MENONAKTIFKAN RT.
 * Di sini POST/PATCH tetap dikunci literal superadmin, dan itu diuji.
 */
const registry = [
	{
		id_rt: "01",
		nama_rt: "RT 01",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheet_id: "S1",
		is_aktif: true,
	},
	{
		id_rt: "02",
		nama_rt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheet_id: "S2",
		is_aktif: true,
	},
	{
		id_rt: "03",
		nama_rt: "RT 03",
		rw: "04",
		kelurahan: "Cikalong",
		spreadsheet_id: "S3",
		is_aktif: true,
	},
];

let sesi: { user: Record<string, unknown> } | null = null;

vi.mock("@/lib/auth", () => ({ auth: async () => sesi }));
vi.mock("@/lib/services/rt-admin", async () => {
	// Kelas error harus NYATA — route memakai `instanceof` untuk memetakan 409.
	const asli = await vi.importActual<typeof import("@/lib/services/rt-admin")>(
		"@/lib/services/rt-admin",
	);
	return {
		...asli,
		listRtAdmin: async () => registry,
		listRtAdminFresh: async () => registry,
		tambahRt: async () => {
			throw new Error("TIDAK BOLEH DIPANGGIL oleh rw");
		},
	};
});
vi.mock("@/lib/tenant/rw", async (asal) => {
	// Hanya nilai `rw` sesi yang dimock; `idRtDalamRw` tetap ASLI supaya
	// penyaringan wilayahnya benar-benar diuji, bukan sekadar dikembalikan.
	const nyata = await asal<typeof import("@/lib/tenant/rw")>();
	return { ...nyata, rwAkunSesi: () => "03" };
});
vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () =>
		registry.map((r) => ({
			idRt: r.id_rt,
			namaRt: r.nama_rt,
			rw: r.rw,
			kelurahan: r.kelurahan,
			spreadsheetId: r.spreadsheet_id,
		})),
	findTenant: async (id: string) =>
		registry.find((r) => r.id_rt === id.toLowerCase()) ?? null,
}));

const { GET, POST } = await import("@/app/api/v1/rt/route");

function sebagai(user: Record<string, unknown>) {
	sesi = { user };
}

beforeEach(() => {
	sesi = null;
});

describe("GET /api/v1/rt — cakupan RW", () => {
	it("rw hanya melihat RT wilayahnya; RT RW 04 tidak muncul", async () => {
		sebagai({ email: "rw03@x.test", role: "rw", status: "aktif", idRt: null });
		const res = await GET();
		const data = (await res.json()).data as { id_rt: string }[];
		expect(data.map((r) => r.id_rt).sort()).toEqual(["01", "02"]);
		expect(data.map((r) => r.id_rt)).not.toContain("03");
	});

	it("superadmin tetap melihat SELURUH registry (jangan break)", async () => {
		sebagai({
			email: "boss@x.test",
			role: "superadmin",
			status: "aktif",
			idRt: null,
		});
		const data = (await (await GET()).json()).data as { id_rt: string }[];
		expect(data.map((r) => r.id_rt).sort()).toEqual(["01", "02", "03"]);
	});

	it("ketua RT → 403 (tak berubah)", async () => {
		sebagai({
			email: "ketua@x.test",
			role: "ketua",
			status: "aktif",
			idRt: "01",
		});
		expect((await GET()).status).toBe(403);
	});

	it("warga → 403", async () => {
		sebagai({ email: "w@x.test", role: "warga", status: "aktif", idRt: "01" });
		expect((await GET()).status).toBe(403);
	});

	it("rw non-aktif → 403 (§9 no.9)", async () => {
		sebagai({
			email: "rw03@x.test",
			role: "rw",
			status: "pending",
			idRt: null,
		});
		expect((await GET()).status).toBe(403);
	});
});

describe("POST /api/v1/rt — rw tidak boleh menambah RT (§9 no.2)", () => {
	it("rw → 403, dan `tambahRt` tak pernah dipanggil", async () => {
		sebagai({ email: "rw03@x.test", role: "rw", status: "aktif", idRt: null });
		const req = new Request("http://x/api/v1/rt", {
			method: "POST",
			body: JSON.stringify({
				id_rt: "09",
				nama_rt: "RT 09",
				rw: "03",
				kelurahan: "Cikalong",
				spreadsheet_id: "S1234567890",
			}),
		});
		const res = await POST(req);
		expect(res.status).toBe(403);
	});
});
