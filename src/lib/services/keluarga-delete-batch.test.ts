import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression: hapus KK muncul error padahal data benar-benar terhapus.
 *
 * deleteKeluarga lama: arsipkan KK (1 updateBy) lalu LOOP per anggota
 * warga — updateBy PER ANGGOTA. updateBy selalu readGrid penuh dulu,
 * jadi KK 5 anggota = 1 read + 1 write (KK) + 5×(read+write) (warga)
 * = 12 Google Sheets API calls sekuensial. Di Vercel Hobby (timeout 10 s)
 * request bisa gagal di tengah jalan → client muncul error, padahal baris
 * KK sudah terarsip → refresh = "data kehapus".
 *
 * Kontrak: pengarsipan anggota harus 1 batch update (appendRows-style
 * values.batchUpdate / values.update multi-range), bukan per-baris.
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

let sheetKeluarga: Record<string, string>[] = [];
let sheetWarga: Record<string, string>[] = [];
let wargaReads = 0;
let wargaWrites = 0; // per-row write calls

vi.mock("@/lib/sheets/repo", () => ({
	ConflictError: class ConflictError extends Error {},
	NotFoundError: class NotFoundError extends Error {},
	getAll: vi.fn(async (tab: string) => {
		if (tab === "keluarga") {
			return sheetKeluarga.map((r) => ({ ...r }));
		}
		wargaReads += 1;
		return sheetWarga.map((r) => ({ ...r }));
	}),
	updateBy: vi.fn(
		async (
			tab: string,
			_c: string,
			id: string,
			patch: Record<string, string>,
			expectVersion?: string,
		) => {
			if (tab === "warga") wargaWrites += 1;
			const sheet = tab === "keluarga" ? sheetKeluarga : sheetWarga;
			const row = sheet.find(
				(r) => (tab === "keluarga" ? r.id_keluarga : r.id_warga) === id,
			);
			if (!row) throw new Error("not found");
			if (
				expectVersion !== undefined &&
				row.diperbarui_pada !== expectVersion
			) {
				const err = new Error("conflict");
				err.name = "ConflictError";
				throw err;
			}
			Object.assign(row, patch);
			return { ...row };
		},
	),
	updateRows: vi.fn(
		async (
			tab: string,
			updates: { id: string; patch: Record<string, string> }[],
		) => {
			const sheet = tab === "keluarga" ? sheetKeluarga : sheetWarga;
			for (const u of updates) {
				const row = sheet.find(
					(r) => (tab === "keluarga" ? r.id_keluarga : r.id_warga) === u.id,
				);
				if (!row) throw new Error("not found");
				Object.assign(row, u.patch);
			}
		},
	),
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: vi.fn(async (_t: unknown, fn: () => unknown) => fn()),
}));
vi.mock("@/lib/tenant/active", () => ({
	activeCacheKey: vi.fn(async (k: string) => `rt01:${k}`),
}));

import * as keluarga from "@/lib/services/keluarga";

function mkKK(id: string): Record<string, string> {
	return {
		id_keluarga: id,
		no_kk: `32${id}`,
		nama_kepala_keluarga: `KK ${id}`,
		is_aktif: "TRUE",
		diperbarui_pada: "2026-09-07T10:00:00.000Z",
		diperbarui_oleh: "a@x",
	};
}
function mkWarga(id: string, kk: string): Record<string, string> {
	return {
		id_warga: id,
		id_keluarga: kk,
		is_aktif: "TRUE",
		diperbarui_pada: "2026-09-07T10:00:00.000Z",
		diperbarui_oleh: "a@x",
	};
}

describe("hapus KK tidak error-namun-sukses — batch archive anggota", () => {
	beforeEach(() => {
		store.clear();
		wargaReads = 0;
		wargaWrites = 0;
		sheetKeluarga = [mkKK("KK1")];
		sheetWarga = [
			mkWarga("W1", "KK1"),
			mkWarga("W2", "KK1"),
			mkWarga("W3", "KK1"),
			mkWarga("W4", "KK1"),
			mkWarga("W5", "KK1"),
			mkWarga("W6", "KK2"),
		];
	});

	it("semua anggota terarsip", async () => {
		await keluarga.deleteKeluarga("KK1", "x@y", undefined);
		const members = sheetWarga.filter((w) => w.id_keluarga === "KK1");
		for (const m of members) expect(m.is_aktif).toBe("FALSE");
		// Anggota KK lain tidak ikut terarsip.
		expect(sheetWarga.find((w) => w.id_warga === "W6")?.is_aktif).toBe("TRUE");
	});

	it("jumlah read/write terbatas — tidak per-baris", async () => {
		await keluarga.deleteKeluarga("KK1", "x@y", undefined);
		// 1 read warga (sekali), 1 batch write warga, nol updateBy per-baris.
		expect(wargaReads).toBe(1);
		expect(wargaWrites).toBe(0); // tidak ada updateBy per-baris untuk warga
	});

	it("409 bila versi KK tidak cocok — tanpa mengarsipkan anggota", async () => {
		await expect(
			keluarga.deleteKeluarga("KK1", "x@y", "2020-01-01T00:00:00.000Z"),
		).rejects.toMatchObject({ name: "ConflictError" });
		const members = sheetWarga.filter((w) => w.id_keluarga === "KK1");
		for (const m of members) expect(m.is_aktif).toBe("TRUE");
	});
});
