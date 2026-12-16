import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression: 409 palsu saat edit (§8 optimistic lock).
 *
 * GET detail nyerve dari cache 60 s per serverless instance. Di Vercel,
 * GET mendarat di instance A (cache versi T0), PATCH di instance B (fresh).
 * Form edit memakai diperbarui_pada dari GET sebagai If-Match → PATCH di
 * instance B bandingkan dengan versi terbaru → 409 padahal tidak ada yang
 * mengubah data.
 *
 * Kontrak: read yang menghasilkan token lock (detail untuk form edit) harus
 * FRESH — tidak boleh lewat cached(). Read untuk list/dashboard tetap boleh
 * cached.
 */

const store = new Map<string, { at: number; value: unknown }>();

vi.mock("@/lib/cache", () => ({
	cached: vi.fn(async (_key: string, loader: () => Promise<unknown>) => {
		const hit = store.get(_key);
		if (hit && Date.now() - hit.at < 60_000) return hit.value;
		const value = await loader();
		store.set(_key, { at: Date.now(), value });
		return value;
	}),
	invalidate: vi.fn((key?: string) => {
		if (!key) {
			store.clear();
			return;
		}
		const suffix = `:${key}`;
		for (const k of store.keys()) {
			if (k === key || k.endsWith(suffix)) store.delete(k);
		}
	}),
}));

// Simulate TWO spreadsheets reads: first returns version T0, after a
// "concurrent edit" the sheet returns T1. updateBy must always see fresh.
let sheetKeluarga: Record<string, string>[] = [];
let readCount = 0;

vi.mock("@/lib/sheets/repo", () => ({
	ConflictError: class ConflictError extends Error {},
	NotFoundError: class NotFoundError extends Error {},
	getAll: vi.fn(async (tab: string) => {
		readCount += 1;
		if (tab === "keluarga") return sheetKeluarga.map((r) => ({ ...r }));
		return [];
	}),
	updateBy: vi.fn(async (_tab, _col, id, patch, expectVersion) => {
		const row = sheetKeluarga.find((r) => r.id_keluarga === id);
		if (!row) throw new Error("not found");
		if (expectVersion !== undefined && row.diperbarui_pada !== expectVersion) {
			const err = new Error("conflict");
			err.name = "ConflictError";
			throw err;
		}
		return { ...row, ...patch };
	}),
}));

// Tenant context: fixed RT.
vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: vi.fn(async (_t: unknown, fn: () => unknown) => fn()),
}));
vi.mock("@/lib/tenant/active", () => ({
	activeCacheKey: vi.fn(async (k: string) => `rt01:${k}`),
}));

import * as keluarga from "@/lib/services/keluarga";

const KK = {
	id_keluarga: "KK1",
	no_kk: "3201",
	nama_kepala_keluarga: "Budi",
	is_aktif: "TRUE",
	diperbarui_pada: "2026-09-07T10:00:00.000Z",
	diperbarui_oleh: "a@x",
} as Record<string, string>;

describe("edit tidak 409 palsu — read-for-write fresh", () => {
	beforeEach(() => {
		store.clear();
		readCount = 0;
		sheetKeluarga = [{ ...KK }];
	});

	it("getKeluargaByIdFresh mengembalikan versi terbaru walau cache hangat", async () => {
		// Warm the cache with version T0.
		await keluarga.getKeluarga("KK1");
		// Concurrent edit bumps the sheet to T1 (other instance).
		sheetKeluarga = [{ ...KK, diperbarui_pada: "2026-09-07T11:00:00.000Z" }];
		// Fresh read must NOT serve the stale T0 from cache.
		const fresh = await keluarga.getKeluargaByIdFresh("KK1");
		expect(fresh?.diperbarui_pada).toBe("2026-09-07T11:00:00.000Z");
	});

	it("getKeluargaByIdFresh benar-benar bypass cache (membaca ulang sheet)", async () => {
		await keluarga.getKeluarga("KK1"); // warms cache, 1 sheet read
		const readsAfterWarm = readCount;
		await keluarga.getKeluargaByIdFresh("KK1");
		expect(readCount).toBe(readsAfterWarm + 1); // fresh read hit the sheet
	});
});
