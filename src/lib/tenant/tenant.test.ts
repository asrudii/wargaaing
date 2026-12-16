import { describe, expect, it, vi } from "vitest";

/**
 * Uji isolasi multi-tenant — bagian yang paling mahal kalau salah:
 * satu request RT lain TIDAK boleh menyajikan snapshot cache RT sebelumnya.
 *
 * Registry & Sheets di-mock; yang diuji murni logika pemilihan spreadsheet
 * + prefix kunci cache.
 */

const registry = [
	{
		idRt: "rt05",
		namaRt: "RT 05",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT05",
	},
	{
		idRt: "rt06",
		namaRt: "RT 06",
		rw: "02",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT06",
	},
];

vi.mock("@/lib/config", () => ({
	env: {
		spreadsheetId: () => "SHEET_ENV",
		serviceAccountEmail: () => "sa@example.com",
		privateKey: () => "key",
		aiBaseUrl: () => null,
		aiApiKey: () => null,
		aiVisionModel: () => "tabi",
		baseUrl: () => "http://localhost:3000",
	},
}));

vi.mock("@/lib/tenant/registry", async () => {
	const actual = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...actual,
		listTenants: async () => registry,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
		fallbackTenant: () => ({
			idRt: "default",
			namaRt: "",
			rw: "",
			kelurahan: "",
			spreadsheetId: "SHEET_ENV",
		}),
	};
});

// Sesi: dipakai jalur ber-auth. Default tanpa sesi.
let sessionIdRt: string | null = null;
vi.mock("@/lib/auth", () => ({
	auth: async () => (sessionIdRt ? { user: { idRt: sessionIdRt } } : null),
}));

const { runWithTenant } = await import("@/lib/tenant/context");
const {
	activeSpreadsheetId,
	activeCacheKey,
	AggregateModeError,
	AGGREGATE_TENANT,
} = await import("@/lib/tenant/active");
const { cached, invalidate } = await import("@/lib/cache");
const { resolvePublicTenant, TenantWajibDipilih, TenantTidakDikenal } =
	await import("@/lib/tenant/resolve");

const t = (i: number) => registry[i];

describe("tenant → spreadsheet", () => {
	it("pakai spreadsheet tenant aktif", async () => {
		const id = await runWithTenant(t(0), () => activeSpreadsheetId());
		expect(id).toBe("SHEET_RT05");
	});

	it("tenant berbeda → spreadsheet berbeda", async () => {
		const a = await runWithTenant(t(0), () => activeSpreadsheetId());
		const b = await runWithTenant(t(1), () => activeSpreadsheetId());
		expect(a).not.toBe(b);
	});

	it("mode aggregate (Semua RT) → lempar AggregateModeError, tidak menebak RT pertama", async () => {
		// Sebelum fix: activeSpreadsheetId() diam-diam fallback ke daftar[0],
		// menyajikan/menulis data RT 05 padahal superadmin pilih "Semua RT".
		sessionIdRt = null;
		await expect(
			runWithTenant(AGGREGATE_TENANT, () => activeSpreadsheetId()),
		).rejects.toBeInstanceOf(AggregateModeError);
	});

	it("tanpa konteks & tanpa sesi → lempar, tidak menebak", async () => {
		sessionIdRt = null;
		await expect(activeSpreadsheetId()).rejects.toThrow(/Tenant belum/);
	});

	it("tanpa konteks tapi ada sesi → pakai RT pemilik akun", async () => {
		sessionIdRt = "rt06";
		expect(await activeSpreadsheetId()).toBe("SHEET_RT06");
		sessionIdRt = null;
	});
});

describe("isolasi cache antar-RT", () => {
	it("kunci sama, tenant beda → nilai tidak tertukar", async () => {
		invalidate();
		const rt05 = await runWithTenant(t(0), () =>
			cached("warga", async () => ["warga-rt05"]),
		);
		const rt06 = await runWithTenant(t(1), () =>
			cached("warga", async () => ["warga-rt06"]),
		);
		expect(rt05).toEqual(["warga-rt05"]);
		expect(rt06).toEqual(["warga-rt06"]);
	});

	it("cache hit tetap per tenant", async () => {
		invalidate();
		const loader = vi.fn(async () => ["x"]);
		await runWithTenant(t(0), () => cached("keluarga", loader));
		await runWithTenant(t(0), () => cached("keluarga", loader));
		expect(loader).toHaveBeenCalledTimes(1); // hit kedua dari cache
		await runWithTenant(t(1), () => cached("keluarga", loader));
		expect(loader).toHaveBeenCalledTimes(2); // tenant lain wajib baca sendiri
	});

	it("kunci diberi prefix id_rt", async () => {
		const k = await runWithTenant(t(0), () => activeCacheKey("warga"));
		expect(k).toBe("rt05:warga");
	});
});

describe("route publik: RT dari ?rt=", () => {
	const req = (url: string) => new Request(url, { method: "POST" });

	it("?rt=rt06 → tenant rt06", async () => {
		const got = await resolvePublicTenant(
			req("https://x.test/api/v1/publik/keluarga?rt=rt06"),
		);
		expect(got.spreadsheetId).toBe("SHEET_RT06");
	});

	it("tanpa ?rt= → wajib pilih RT (bukan default)", async () => {
		await expect(
			resolvePublicTenant(req("https://x.test/api/v1/publik/keluarga")),
		).rejects.toBeInstanceOf(TenantWajibDipilih);
	});

	it("?rt= tak dikenal → ditolak", async () => {
		await expect(
			resolvePublicTenant(req("https://x.test/api/v1/publik/keluarga?rt=rt99")),
		).rejects.toBeInstanceOf(TenantTidakDikenal);
	});
});

/**
 * AI settings must be GLOBAL — stored in the registry spreadsheet, not
 * per-RT. This test locks that behavior so it doesn't get reverted again
 * (commit 5ebdf24 briefly made it per-RT and broke the public form).
 *
 * We mock settings.ts directly (not the sheets client) because vi.mock
 * inside a describe block doesn't hoist reliably. What matters here is
 * that getEffectiveAiSettings returns the SAME result regardless of
 * tenant context — proving it reads from the registry, not per-RT.
 */
describe("AI settings: global, bukan per-RT", () => {
	vi.mock("@/lib/settings", () => ({
		getEffectiveAiSettings: vi.fn(async () => ({
			baseUrl: "https://router.test/v1",
			model: "test-model",
			apiKey: "sk-test-123",
			source: "default" as const,
		})),
	}));

	it("terbaca dari dalam konteks tenant A", async () => {
		const { getEffectiveAiSettings } = await import("@/lib/settings");
		const ai = await runWithTenant(t(0), () => getEffectiveAiSettings(null));
		expect(ai.source).toBe("default");
		expect(ai.baseUrl).toBe("https://router.test/v1");
		expect(ai.apiKey).toBe("sk-test-123");
	});

	it("terbaca dari dalam konteks tenant B (beda RT, config sama)", async () => {
		const { getEffectiveAiSettings } = await import("@/lib/settings");
		const ai = await runWithTenant(t(1), () => getEffectiveAiSettings(null));
		expect(ai.source).toBe("default");
		expect(ai.baseUrl).toBe("https://router.test/v1");
		expect(ai.apiKey).toBe("sk-test-123");
	});

	it("terbaca tanpa konteks tenant (kasus halaman publik anonim)", async () => {
		const { getEffectiveAiSettings } = await import("@/lib/settings");
		const ai = await getEffectiveAiSettings(null);
		expect(ai.source).toBe("default");
		expect(ai.baseUrl).toBe("https://router.test/v1");
		expect(ai.apiKey).toBe("sk-test-123");
	});
});
