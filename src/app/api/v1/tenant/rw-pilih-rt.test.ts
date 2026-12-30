import { describe, expect, it, vi } from "vitest";

/**
 * Pin pemilih RT untuk pengurus `rw` — "bisa lihat semua data warga dan filter
 * per rt" (Udi 2026-09-23).
 *
 * `rw` memakai mekanisme switcher yang SAMA dengan superadmin (cookie
 * `selected_rt`), tapi:
 *  - daftar pilihannya disaring ke wilayahnya (bukan seluruh registry), dan
 *  - `POST` menolak slug RT di luar wilayahnya — cookie bisa diset manual,
 *    jadi menyembunyikan pilihan dari dropdown saja tidak cukup.
 *  - `_all` untuk `rw` berarti `_rw` (seluruh wilayahnya), BUKAN seluruh
 *    registry.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status: string;
} | null = null;
const sesiAktif = (role: string, idRt: string | null, status = "aktif") => {
	sesi = { email: `${role}@x.test`, role, idRt, status };
};

process.env.NEXT_PUBLIC_RW = "03";

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/tenant/registry", () => {
	const TENANT = [
		{
			idRt: "01",
			namaRt: "RT 01",
			rw: "03",
			kelurahan: "X",
			spreadsheetId: "s01",
		},
		{
			idRt: "02",
			namaRt: "RT 02",
			rw: "03",
			kelurahan: "X",
			spreadsheetId: "s02",
		},
		{
			idRt: "05",
			namaRt: "RT 05",
			rw: "04",
			kelurahan: "X",
			spreadsheetId: "s05",
		},
	];
	return {
		listTenants: async () => TENANT,
		findTenant: async (id: string) => TENANT.find((t) => t.idRt === id),
		fallbackTenant: () => TENANT[0],
	};
});

let cookieTerpilih = "";
vi.mock("next/headers", () => ({
	cookies: async () => ({
		get: (n: string) =>
			n === "selected_rt" && cookieTerpilih
				? { value: cookieTerpilih }
				: undefined,
	}),
}));

const { GET: getSelected } = await import("@/app/api/v1/tenant/selected/route");
const { POST: pilihRt, DELETE: hapusRt } = await import(
	"@/app/api/v1/tenant/select/route"
);
const { POST: postKeluarga } = await import("@/app/api/v1/keluarga/route");

const pilih = (rt: string) =>
	pilihRt(
		new Request("https://x.test/api/v1/tenant/select", {
			method: "POST",
			body: JSON.stringify({ rt }),
			headers: { "Content-Type": "application/json" },
		}),
	);

describe("rw — pemilih RT (/tenant/selected)", () => {
	it("daftar pilihan HANYA RT wilayahnya, tanpa RT RW lain", async () => {
		sesiAktif("rw", null);
		cookieTerpilih = "";
		const body = await (await getSelected()).json();
		const id = body.data.rt.map((r: { id_rt: string }) => r.id_rt);
		expect(id).toContain("_rw");
		expect(id).toContain("01");
		expect(id).toContain("02");
		expect(id).not.toContain("05");
		expect(id).not.toContain("_all");
	});

	it("default = `_rw` (Semua RT wilayah)", async () => {
		sesiAktif("rw", null);
		cookieTerpilih = "";
		const body = await (await getSelected()).json();
		expect(body.data.selected.id_rt).toBe("_rw");
		expect(body.data.locked).toBe(false);
	});

	it("cookie di luar wilayah (05) diabaikan → jatuh ke `_rw`", async () => {
		sesiAktif("rw", null);
		cookieTerpilih = "05";
		const body = await (await getSelected()).json();
		expect(body.data.selected.id_rt).toBe("_rw");
	});

	it("cookie RT wilayah (02) dihormati", async () => {
		sesiAktif("rw", null);
		cookieTerpilih = "02";
		const body = await (await getSelected()).json();
		expect(body.data.selected.id_rt).toBe("02");
	});

	it("superadmin tetap melihat seluruh registry + `_all`", async () => {
		sesiAktif("superadmin", null);
		cookieTerpilih = "";
		const body = await (await getSelected()).json();
		const id = body.data.rt.map((r: { id_rt: string }) => r.id_rt);
		expect(id).toContain("_all");
		expect(id).toContain("05");
	});

	it("ketua ber-id_rt tetap locked (tak berubah)", async () => {
		sesiAktif("ketua", "01");
		const body = await (await getSelected()).json();
		expect(body.data.locked).toBe(true);
	});
});

describe("rw — POST /tenant/select", () => {
	it("rw boleh pilih RT di wilayahnya", async () => {
		sesiAktif("rw", null);
		const res = await pilih("02");
		expect(res.status).toBe(200);
		expect(res.cookies.get("selected_rt")?.value).toBe("02");
	});

	it("rw kirim RT di RW lain (05) → 404, cookie TIDAK diset", async () => {
		sesiAktif("rw", null);
		const res = await pilih("05");
		expect(res.status).toBe(404);
		expect(res.cookies.get("selected_rt")).toBeUndefined();
	});

	it("rw kirim `_all` → disimpan sebagai `_rw` (wilayahnya, bukan registry)", async () => {
		sesiAktif("rw", null);
		const res = await pilih("_all");
		expect(res.status).toBe(200);
		expect(res.cookies.get("selected_rt")?.value).toBe("_rw");
	});

	it("superadmin kirim `_all` → tetap `_all`", async () => {
		sesiAktif("superadmin", null);
		const res = await pilih("_all");
		expect(res.cookies.get("selected_rt")?.value).toBe("_all");
	});

	it("warga ber-id_rt → 403 (tak boleh pilih RT)", async () => {
		sesiAktif("warga", "01");
		expect((await pilih("02")).status).toBe(403);
	});

	it("DELETE untuk rw → `_rw`, bukan `_all`", async () => {
		sesiAktif("rw", null);
		const res = await hapusRt();
		expect(res.cookies.get("selected_rt")?.value).toBe("_rw");
	});
});

describe("rw — read-only", () => {
	it("POST /keluarga oleh rw → 403 RW_READ_ONLY, bukan 500", async () => {
		sesiAktif("rw", null);
		const res = await postKeluarga(
			new Request("https://x.test/api/v1/keluarga", {
				method: "POST",
				body: JSON.stringify({}),
				headers: { "Content-Type": "application/json" },
			}),
		);
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RW_READ_ONLY");
	});
});
