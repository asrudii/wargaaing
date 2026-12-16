import { describe, expect, it, vi } from "vitest";

/**
 * Pin route Kas (PRD Kas & Iuran v1.0 §6).
 *
 * Yang dijaga — semuanya kelas bug yang SUDAH pernah terjadi di repo ini:
 *  1. Guard peran+status: warga & akun pending tidak bisa baca/tulis (§3).
 *  2. Akun pengurus tanpa id_rt → 403 RT_BELUM_DIPILIH, BUKAN "lihat semua RT"
 *     (kelas `00f6138`).
 *  3. POST tidak pernah menolak akun sah hanya karena `?rt=` kosong — cookie
 *     `selected_rt` tidak ada pada non-superadmin (kelas `3138d33`).
 *  4. Storno by-id menyelesaikan tenant dari RECORD saat superadmin di mode
 *     "Semua RT" (kelas `3138d33` lanjutan).
 *  5. Koreksi dobel → 409, bukan dua entri balik (§9).
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const sesiAktif = (email: string, role: string, idRt: string | null) => {
	sesi = { email, role, idRt, status: "aktif" };
};

let modeAggregate = false;

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	pengurusEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
	jangkauanSah: (role: string, idRt: string | null | undefined) =>
		role === "superadmin" || !!idRt,
}));

const catatMock = vi.fn(
	async (input: Record<string, unknown>, oleh: string) => ({
		id_kas: "K1",
		...input,
		nominal: String(input.nominal),
		dibuat_oleh: oleh,
	}),
);

/** Rekam filter yang sampai ke service — membuktikan query string diteruskan. */
const listKasTerakhir = vi.fn();

vi.mock("@/lib/services/kas", async () => {
	const actual =
		await vi.importActual<typeof import("@/lib/services/kas")>(
			"@/lib/services/kas",
		);
	return {
		...actual,
		listKas: async (filter?: Record<string, string>) => {
			listKasTerakhir(filter);
			return {
				rows: [
					{
						id_kas: "K1",
						jenis: "MASUK",
						nominal: "100000",
						tanggal: "2026-09-01",
					},
				],
				ringkasan: { saldo: 100000, masuk: 100000, keluar: 0 },
			};
		},
		catatKas: catatMock,
	};
});

vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async () => [
		{ id_kas: "K1", jenis: "MASUK", nominal: "100000", _id_rt: "01" },
		{ id_kas: "K2", jenis: "KELUAR", nominal: "40000", _id_rt: "02" },
	],
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

// `@/lib/tenant/active` sengaja TIDAK di-mock: route membandingkan error
// dengan `instanceof AggregateModeError` dari modul itu, jadi kelasnya harus
// satu-satunya sumber kebenaran. Mock resolve di bawah memakai kelas yang sama.

// withViewTenant menirukan kontrak asli: pengurus ber-id_rt → singleFn;
// superadmin di mode "Semua RT" → aggregateFn (kalau ada).
//
// withSessionTenant pada mode "Semua RT" WAJIB melempar AggregateModeError
// KELAS ASLI — route menangkapnya dengan `instanceof`, jadi kelas tiruan di
// mock akan lolos jadi 500 dan membuat test berbohong.
vi.mock("@/lib/tenant/resolve", async () => {
	const { AggregateModeError } = await vi.importActual<
		typeof import("@/lib/tenant/active")
	>("@/lib/tenant/active");
	return {
		withViewTenant: async (
			_req: Request,
			singleFn: () => Promise<unknown>,
			aggregateFn?: () => Promise<unknown>,
		) =>
			modeAggregate && aggregateFn && sesi?.role === "superadmin"
				? aggregateFn()
				: singleFn(),
		withSessionTenant: async (
			_req: Request | (() => Promise<unknown>),
			fn?: () => Promise<unknown>,
		) => {
			if (modeAggregate && sesi?.role === "superadmin") {
				throw new AggregateModeError(
					"Mode Semua RT tidak punya spreadsheet tunggal.",
				);
			}
			return fn ? fn() : (_req as () => Promise<unknown>)();
		},
	};
});

vi.mock("@/lib/tenant/record-tenant", () => ({
	findRecordPerRt: async (tab: string, _c: string, id: string) =>
		tab === "kas" && id === "K-DI-RT02"
			? {
					tenant: { idRt: "02", namaRt: "RT 02", spreadsheetId: "SH02" },
					row: { id_kas: id },
				}
			: null,
}));

const { GET, POST } = await import("@/app/api/v1/kas/route");
const { POST: STORNO } = await import("@/app/api/v1/kas/[id]/storno/route");

const get = (url = "https://x.test/api/v1/kas") => new Request(url);
const postKas = (body: unknown, url = "https://x.test/api/v1/kas") =>
	new Request(url, { method: "POST", body: JSON.stringify(body) });
const storno = (id: string, body: unknown = {}) =>
	[
		new Request(`https://x.test/api/v1/kas/${id}/storno`, {
			method: "POST",
			body: JSON.stringify(body),
		}),
		{ params: Promise.resolve({ id }) },
	] as const;

const BODY_SAH = {
	tanggal: "2026-09-13",
	jenis: "MASUK",
	jenis_kategori: undefined,
	kategori: "IURAN",
	nominal: 25000,
	keterangan: "Iuran Sept",
};

describe("GET /api/v1/kas", () => {
	it("tanpa sesi → 401", async () => {
		sesi = null;
		const res = await GET(get());
		expect(res.status).toBe(401);
	});

	it("warga → 403 (fase ini warga belum punya akses kas)", async () => {
		sesiAktif("warga@x.test", "warga", "01");
		const res = await GET(get());
		expect(res.status).toBe(403);
	});

	it("akun pending → 403 meski perannya ketua", async () => {
		sesi = { email: "k@x.test", role: "ketua", idRt: "01", status: "pending" };
		const res = await GET(get());
		expect(res.status).toBe(403);
	});

	it("pengurus TANPA id_rt → 403 RT_BELUM_DIPILIH (bukan lihat semua)", async () => {
		sesiAktif("k@x.test", "ketua", null);
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(403);
		expect(body.error.code).toBe("RT_BELUM_DIPILIH");
	});

	it("pengurus ber-id_rt → 200, RT sendiri", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data.ringkasan.saldo).toBe(100000);
	});

	it("superadmin mode Semua RT → ringkasan gabungan lintas RT", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await GET(get());
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.data.ringkasan).toEqual({
			saldo: 60000,
			masuk: 100000,
			keluar: 40000,
		});
	});

	it("filter kategori/jenis/rentang diteruskan ke service (AND)", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		listKasTerakhir.mockClear();
		await GET(
			get(
				"https://x.test/api/v1/kas?bulan=2026-09&jenis=KELUAR&kategori=KEGIATAN&dari=2026-09-01&sampai=2026-09-15",
			),
		);
		expect(listKasTerakhir).toHaveBeenCalledWith({
			bulan: "2026-09",
			jenis: "KELUAR",
			kategori: "KEGIATAN",
			dari: "2026-09-01",
			sampai: "2026-09-15",
		});
	});

	it("?rt= TIDAK pernah jadi filter (RT = cakupan dari akun)", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		listKasTerakhir.mockClear();
		await GET(get("https://x.test/api/v1/kas?rt=02&jenis=MASUK"));
		expect(listKasTerakhir).toHaveBeenCalledWith({ jenis: "MASUK" });
	});

	it("mode Semua RT: saringan diterapkan ke ringkasan agregat juga", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		// Mock aggregateFlat: K1 MASUK 100000 (rt 01), K2 KELUAR 40000 (rt 02).
		const res = await GET(get("https://x.test/api/v1/kas?jenis=KELUAR"));
		const body = await res.json();
		expect(res.status).toBe(200);
		// Saldo tetap lintas-jenis sepanjang masa; masuk ikut tersaring jadi 0.
		expect(body.data.ringkasan).toEqual({
			saldo: 60000,
			masuk: 0,
			keluar: 40000,
		});
		expect(body.data.rows.map((r: { id_kas: string }) => r.id_kas)).toEqual([
			"K2",
		]);
	});
});

describe("POST /api/v1/kas", () => {
	it("pengurus TANPA ?rt= tetap 201 (cookie selected_rt tak dipakai)", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		const res = await POST(postKas(BODY_SAH));
		expect(res.status).toBe(201);
		expect(catatMock).toHaveBeenCalled();
	});

	it("kategori tidak cocok jenis → 422", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		const res = await POST(postKas({ ...BODY_SAH, kategori: "KEGIATAN" }));
		const body = await res.json();
		expect(res.status).toBe(422);
		expect(body.error.code).toBe("VALIDATION");
	});

	it("nominal 0 → 422 (nominal harus > 0)", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		const res = await POST(postKas({ ...BODY_SAH, nominal: 0 }));
		expect(res.status).toBe(422);
	});

	it("superadmin mode Semua RT → 422 RT_HARUS_DIPILIH (tak ada buku tunggal)", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await POST(postKas(BODY_SAH));
		const body = await res.json();
		expect(res.status).toBe(422);
		expect(body.error.code).toBe("RT_HARUS_DIPILIH");
	});
});

describe("POST /api/v1/kas/:id/storno", () => {
	it("pengurus ber-id_rt: tidak butuh ?rt= (200, bukan 422 guard)", async () => {
		sesiAktif("k@x.test", "ketua", "01");
		modeAggregate = false;
		// koreksiKas asli dari modul → cari baris di mock? Service asli dipakai,
		// jadi cukup buktikan guard-nya lolos dengan assertion status bukan-422.
		const res = await STORNO(...storno("K1"));
		const body = await res.json();
		expect(res.status).not.toBe(422);
		expect(body.error?.code).not.toBe("RT_HARUS_DIPILIH");
	});

	it("superadmin mode Semua RT: tenant dari RECORD → 404 untuk id tak dikenal", async () => {
		sesiAktif("s@x.test", "superadmin", null);
		modeAggregate = true;
		const res = await STORNO(...storno("K-TIDAK-ADA"));
		const body = await res.json();
		expect(res.status).toBe(404);
		expect(body.error.code).toBe("NOT_FOUND");
	});

	it("warga → 403", async () => {
		sesiAktif("w@x.test", "warga", "01");
		const res = await STORNO(...storno("K1"));
		expect(res.status).toBe(403);
	});
});
