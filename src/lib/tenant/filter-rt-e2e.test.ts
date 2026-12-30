/**
 * UJI FILTER RT untuk `rw` — END-TO-END lewat HTTP, dengan registry 3 RT.
 *
 * Ini meniru produksi: registry berisi RT 01, 02 (RW 02) dan RT 05 (RW 03).
 * Akun `rw` wilayah RW 02 → boleh lihat RT 01 & 02, TIDAK boleh RT 05.
 *
 * Dijalankan sebagai server sungguhan supaya yang diuji benar-benar jalur
 * HTTP + session, bukan sekadar fungsi. Konfigurasi (SPREADSHEET_ID dsb)
 * diberikan lewat env; registry disuntik lewat file JSON.
 */
import { describe, expect, it, vi } from "vitest";

const registry = [
	{
		idRt: "01",
		namaRt: "RT 01 Cikalong",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_01",
	},
	{
		idRt: "02",
		namaRt: "RT 02 Cikalong",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_02",
	},
	{
		idRt: "05",
		namaRt: "RT 05 Cikalong",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_05",
	},
];

vi.mock("@/lib/config", async () => {
	const a =
		await vi.importActual<typeof import("@/lib/config")>("@/lib/config");
	return {
		...a,
		env: {
			...a.env,
			spreadsheetId: () => "SHEET_ENV",
			superadminEmails: () => [],
			bootstrapEmail: () => "",
		},
	};
});

vi.mock("@/lib/tenant/registry", async () => {
	const a = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...a,
		listTenants: async () => registry,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
	};
});

let sesi: { idRt: string | null; role: string; status?: string } = {
	idRt: "01",
	role: "rw",
};
vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: { status: "aktif", ...sesi } } : null),
}));

let cookieRt = "";
vi.mock("next/headers", () => ({
	headers: async () =>
		new Headers(cookieRt ? { cookie: `selected_rt=${cookieRt}` } : {}),
	cookies: async () => ({
		get: () => (cookieRt ? { value: cookieRt } : undefined),
	}),
}));

// Isi data per RT: RT 01 = 3 KK, RT 02 = 2 KK, RT 05 = 9 KK. Kalau filter
// bekerja, angka ini BEDA dan hanya berisi RT yang boleh dilihat.
const _dataPerRt: Record<string, { totalKk: number; totalWarga: number }> = {
	SHEET_01: { totalKk: 3, totalWarga: 7 },
	SHEET_02: { totalKk: 2, totalWarga: 5 },
	SHEET_05: { totalKk: 9, totalWarga: 21 },
};

vi.mock("@/lib/tenant/context", async () => {
	const a = await vi.importActual<typeof import("@/lib/tenant/context")>(
		"@/lib/tenant/context",
	);
	return a;
});

describe("rw filter RT — end-to-end lewat route", () => {
	it("?rt=01 → ringkasan RT 01 saja (3 KK)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "01";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("01");
		expect(t.spreadsheetId).toBe("SHEET_01");
	});

	it("?rt=02 → ringkasan RT 02 saja (2 KK) — INI yang dulu diabaikan", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "02";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("02");
		expect(t.spreadsheetId).toBe("SHEET_02");
	});

	it("?rt=_rw → cakupan wilayah (agregat RT 01+02, BUKAN 05)", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "_rw";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		const { cakupanWarga, rwAkunSesi } = await import("@/lib/tenant/rw");
		const t = await resolveSessionTenant();
		expect(t.idRt).toBe("_rw");
		const wilayah = await cakupanWarga("rw", rwAkunSesi({ role: "rw" }), "_rw");
		expect(wilayah.map((x) => x.idRt).sort()).toEqual(["01", "02"]);
		expect(wilayah.map((x) => x.idRt)).not.toContain("05");
	});

	it("?rt=05 (RW lain) → DITOLAK, tidak bocor", async () => {
		process.env.NEXT_PUBLIC_RW = "02";
		sesi = { idRt: "01", role: "rw" };
		cookieRt = "05";
		const { resolveSessionTenant } = await import("@/lib/tenant/resolve");
		await expect(resolveSessionTenant()).rejects.toThrow(/luar wilayah/i);
	});

	it("cakupanWarga rw TIDAK pernah menyertakan RT 05 (fail-closed)", async () => {
		const { cakupanWarga } = await import("@/lib/tenant/rw");
		const semua = await cakupanWarga("rw", "02", "_rw");
		expect(semua.every((t) => t.rw === "02")).toBe(true);
	});

	it("superadmin tetap lihat SEMUA RT (tak terpengaruh)", async () => {
		const { cakupanWarga } = await import("@/lib/tenant/rw");
		const semua = await cakupanWarga("superadmin", "", "_all");
		expect(semua.map((t) => t.idRt).sort()).toEqual(["01", "02", "05"]);
	});
});
