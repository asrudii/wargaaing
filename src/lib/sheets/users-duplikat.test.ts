import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression: akun duplikat tidak bisa dihapus (13 Sep, produksi).
 *
 * `users.email` adalah PK logis tanpa unique constraint di belakangnya.
 * `createPendingUser` membaca snapshot cache 60 s, jadi dua login di dalam
 * TTL sama-sama melihat "belum ada" dan sama-sama append — 3 baris untuk satu
 * email dalam 1,6 s. `deleteUser` (deleteRow) hanya menghapus baris PERTAMA
 * yang cocok; sisanya muncul lagi sebagai pending setelah refetch, terbaca
 * sebagai "akun tidak bisa dihapus".
 *
 * Fix yang diuji:
 * 1. deleteUser menghapus SEMUA baris yang cocok (deleteRows multi-match).
 * 2. createPendingUser membaca FRESH (listUsersFresh), bukan snapshot 60 s.
 *
 * ponytail: race satu-tick (dua login di antara read dan append yang sama-sama
 * berjalan) masih terbuka — butuh conditional append atau lock per email.
 * Jendelanya menyusut dari 60 s (TTL) jadi satu round trip Sheets.
 */

const H = vi.hoisted(() => {
	const HEADERS = [
		"email",
		"nama",
		"role",
		"id_keluarga_terkait",
		"is_aktif",
		"status",
		"no_kk_klaim",
		"nik_klaim",
		"nama_klaim",
		"no_hp",
		"diperbarui_oleh",
		"dibuat_pada",
		"diperbarui_pada",
		"id_rt",
	];
	return {
		HEADERS,
		grid: [] as string[][],
		store: new Map<string, { at: number; value: unknown }>(),
	};
});

vi.mock("@/lib/sheets/repo", () => ({
	getAll: async () => {
		const [headers = [], ...body] = H.grid;
		return body.map((cells) =>
			Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])),
		);
	},
	append: async (_tab: string, row: Record<string, string>) => {
		H.grid.push(H.HEADERS.map((h) => row[h] ?? ""));
	},
	// `createPendingUser` memastikan kolom `users` lengkap sebelum menulis
	// (kata_sandi_hash, username, no_kk_klaim, id_rt). Di test ini tidak ada
	// grid header sungguhan, jadi cukup dianggap sudah lengkap.
	pastikanKolom: async () => undefined,
	updateBy: async () => ({}),
	// Cermin `deleteRows`: hapus SEMUA baris yang idCol-nya cocok, terima id
	// tunggal maupun array, balas jumlah baris yang benar-benar terhapus.
	deleteRows: vi.fn(
		async (tab: string, idCol: string, ids: string | string[]) => {
			if (tab !== "users" || idCol !== "email") return 0;
			const want = new Set(Array.isArray(ids) ? ids : [ids]);
			let n = 0;
			for (let i = H.grid.length - 1; i > 0; i--) {
				if (want.has(H.grid[i][0])) {
					H.grid.splice(i, 1);
					n++;
				}
			}
			return n;
		},
	),
}));

vi.mock("@/lib/tenant/registry", () => ({
	runWithRegistry: (fn: () => unknown) => fn(),
}));

vi.mock("@/lib/cache", () => ({
	cached: vi.fn(async (key: string, loader: () => Promise<unknown>) => {
		const hit = H.store.get(key);
		if (hit && Date.now() - hit.at < 60_000) return hit.value;
		const value = await loader();
		H.store.set(key, { at: Date.now(), value });
		return value;
	}),
	invalidate: vi.fn((key?: string) => {
		if (!key) {
			H.store.clear();
			return;
		}
		for (const k of [...H.store.keys()]) {
			if (k === key || k.endsWith(`:${key}`)) H.store.delete(k);
		}
	}),
}));

import { cached, invalidate } from "@/lib/cache";
import { deleteRows, getAll } from "@/lib/sheets/repo";
import { createPendingUser, deleteUser } from "@/lib/sheets/users";

function row(
	email: string,
	nama: string,
	status: string,
	over: Record<string, string> = {},
): string[] {
	const base: Record<string, string> = {
		email,
		nama,
		role: "warga",
		id_keluarga_terkait: "",
		is_aktif: status === "aktif" ? "TRUE" : "FALSE",
		status,
		no_kk_klaim: "",
		nik_klaim: "",
		nama_klaim: "",
		no_hp: "",
		diperbarui_oleh: "",
		dibuat_pada: "2026-09-13T15:20:05.000Z",
		diperbarui_pada: "2026-09-13T15:20:05.000Z",
		id_rt: "02",
	};
	return H.HEADERS.map((h) => over[h] ?? base[h]);
}

beforeEach(() => {
	H.grid = [H.HEADERS];
	H.store.clear();
	vi.clearAllMocks();
});

describe("deleteUser", () => {
	it("menghapus SEMUA baris dengan email sama, baris lain utuh", async () => {
		H.grid = [
			H.HEADERS,
			row("a@x.com", "A", "aktif"),
			row("dup@x.com", "Uji", "ditolak"),
			row("dup@x.com", "Uji", "pending"),
			row("dup@x.com", "Uji", "pending"),
			row("b@x.com", "B", "aktif"),
		];

		expect(await deleteUser("dup@x.com")).toBe(true);
		expect(deleteRows).toHaveBeenCalledWith("users", "email", "dup@x.com");
		expect((await getAll("users")).map((r) => r.email)).toEqual([
			"a@x.com",
			"b@x.com",
		]);
	});

	it("lookup case-insensitive: argumen di-lowercase, baris exact-match", async () => {
		// Sheet selalu menyimpan email lowercase (createPendingUser). Yang
		// penting: deleteUser menurunkan argumen sebelum match, jadi DELETE
		// dari UI dengan huruf besar tetap menemukan barisnya.
		H.grid = [H.HEADERS, row("dup@x.com", "Uji", "pending")];
		await deleteUser("DUP@X.com");
		expect(deleteRows).toHaveBeenCalledWith("users", "email", "dup@x.com");
		expect(H.grid).toHaveLength(1); // tinggal header
	});

	it("email tak ada -> false dan TIDAK invalidate", async () => {
		H.grid = [H.HEADERS, row("a@x.com", "A", "aktif")];
		expect(await deleteUser("gone@x.com")).toBe(false);
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("createPendingUser", () => {
	it("tidak percaya snapshot cache basi — baca fresh sebelum append", async () => {
		// Kondisi 13 Sep: cache memegang snapshot "belum ada".
		await cached("users", async () => []);
		// Sheet asli sudah berisi barisnya (login lain sempat menulis).
		H.grid = [H.HEADERS, row("ada@x.com", "Ada", "pending")];

		const u = await createPendingUser("ada@x.com", "Ada");
		expect(u.email).toBe("ada@x.com");
		expect(u.status).toBe("pending");
		expect(H.grid).toHaveLength(2); // TIDAK menambah baris duplikat
	});

	it("dua login beruntun di dalam window TTL tetap 1 baris", async () => {
		// Login kedua 1,6 s setelah pertama — masih di dalam TTL 60 s.
		await cached("users", async () => []);
		H.grid = [H.HEADERS];

		await createPendingUser("baru@x.com", "Baru");
		await createPendingUser("baru@x.com", "Baru");

		expect(
			(await getAll("users")).filter((r) => r.email === "baru@x.com"),
		).toHaveLength(1);
	});
});
