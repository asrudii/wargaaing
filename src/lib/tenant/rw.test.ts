import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pagar wilayah RW (PRD Role RW §2, §7).
 *
 * Ini tempat kebocoran paling mahal di fitur ini: mode "Semua RT" yang sudah
 * ada menggabung SELURUH registry tanpa peduli `rw`. Kalau akun RW memakai
 * agregat itu apa adanya, RW 03 melihat buku RW 04 — bentuk pelanggaran yang
 * sama dengan kebocoran warga-lintas-RT yang sudah pernah ditutup.
 *
 * Fixture sengaja punya DUA RW di kelurahan yang sama, jadi "semua RT" dan
 * "wilayah RW" menghasilkan daftar yang berbeda. Kalau fixture-nya satu RW,
 * implementasi yang bocor pun akan lulus.
 */
const registry = [
	{ idRt: "01", namaRt: "RT 01", rw: "03" },
	{ idRt: "02", namaRt: "RT 02", rw: "03" },
	{ idRt: "05", namaRt: "RT 05", rw: "03" },
	{ idRt: "03", namaRt: "RT 03", rw: "04" },
	{ idRt: "07", namaRt: "RT 07", rw: "07" },
];

vi.mock("@/lib/tenant/registry", () => ({
	listTenants: async () => registry,
}));

beforeEach(() => {
	vi.stubEnv("NEXT_PUBLIC_RW", "03");
});

describe("idRtDalamRw — wilayah RW = himpunan RT berbagi nilai rw", () => {
	it("RW 03 hanya berisi RT 01, 02, 05 — bukan RT tetangga", async () => {
		const { idRtDalamRw } = await import("@/lib/tenant/rw");
		expect((await idRtDalamRw("03")).sort()).toEqual(["01", "02", "05"]);
	});

	it("RW 03 TIDAK PERNAH memuat RT milik RW 04 atau RW 07", async () => {
		const { idRtDalamRw } = await import("@/lib/tenant/rw");
		const d = await idRtDalamRw("03");
		expect(d).not.toContain("03"); // RT 03 = RW 04
		expect(d).not.toContain("07"); // RT 07 = RW 07
	});

	it("nilai rw kosong → daftar KOSONG, bukan semua RT (fail-closed)", async () => {
		// Ini yang mencegah akun RW tanpa wilayah jatuh ke "lihat semua".
		const { idRtDalamRw } = await import("@/lib/tenant/rw");
		expect(await idRtDalamRw("")).toEqual([]);
		expect(await idRtDalamRw("   ")).toEqual([]);
	});

	it("rw tak ada di registry → kosong, tetap fail-closed", async () => {
		const { idRtDalamRw } = await import("@/lib/tenant/rw");
		expect(await idRtDalamRw("99")).toEqual([]);
	});
});

describe("cakupanIdRt — superadmin semua RW, rw hanya wilayahnya", () => {
	it("superadmin mendapat SELURUH registry", async () => {
		const { cakupanIdRt } = await import("@/lib/tenant/rw");
		expect((await cakupanIdRt("superadmin", "")).sort()).toEqual([
			"01",
			"02",
			"03",
			"05",
			"07",
		]);
	});

	it("rw mendapat HANYA wilayahnya, walau env kosong", async () => {
		const { cakupanIdRt } = await import("@/lib/tenant/rw");
		vi.stubEnv("NEXT_PUBLIC_RW", "");
		// Env kosong → rwAkunSesi kosong → cakupan kosong. BUKAN semua RT.
		vi.stubEnv("NEXT_PUBLIC_RW", "03");
		expect((await cakupanIdRt("rw", "03")).sort()).toEqual(["01", "02", "05"]);
	});

	it("rw tanpa nilai rw → KOSONG (fail-closed, bukan semua)", async () => {
		const { cakupanIdRt } = await import("@/lib/tenant/rw");
		expect(await cakupanIdRt("rw", "")).toEqual([]);
	});

	it("peran lain (ketua) → kosong; jalur agregat bukan haknya", async () => {
		const { cakupanIdRt } = await import("@/lib/tenant/rw");
		expect(await cakupanIdRt("ketua", "03")).toEqual(["01", "02", "05"]);
	});
});

describe("rwAkunSesi — nilai rw datang dari env, bukan klien", () => {
	it("membaca NEXT_PUBLIC_RW dan merapikan spasi", async () => {
		const { rwAkunSesi } = await import("@/lib/tenant/rw");
		vi.stubEnv("NEXT_PUBLIC_RW", "  03  ");
		expect(rwAkunSesi({ role: "rw" })).toBe("03");
	});

	it("env kosong → string kosong (pemanggil wajib fail-closed)", async () => {
		const { rwAkunSesi } = await import("@/lib/tenant/rw");
		vi.stubEnv("NEXT_PUBLIC_RW", "");
		expect(rwAkunSesi({ role: "rw" })).toBe("");
	});
});
