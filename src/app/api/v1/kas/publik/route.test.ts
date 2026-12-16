import { describe, expect, it, vi } from "vitest";

/**
 * Pin jalur KAS WARGA (PRD Kas §6, §7.1).
 *
 * Yang dijaga — semuanya kelas bug yang sudah pernah terjadi di repo ini:
 *  1. Kolom operasional BENAR-BENAR dibuang di server (`untukPublik`), bukan
 *     disaring di klien. Menyaring di klien bukan kontrol akses: kolomnya tetap
 *     terkirim dan bisa dibaca siapa pun yang membuka devtools.
 *  2. Warga TIDAK bisa memilih RT lewat `?rt=`. Tenant dari SESI; kalau query
 *     dihormati, warga RT 01 bisa membaca buku RT 02.
 *  3. `id_rt` kosong → 403, bukan "lihat semua RT" (kelas `00f6138`).
 *  4. Akun `pending`/`nonaktif` tidak bisa membaca (mereka belum warga sah).
 *  5. Read-only: tak ada jalur tulis di route ini.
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

/** Rekam argumen `listKas` supaya bisa dibuktikan tenant diambil dari sesi. */
const listKasTerakhir = vi.fn();

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

// `jangkauanSah` dari modul ASLI — yang diuji semantiknya, bukan tiruannya.
vi.mock("@/lib/auth/roles", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/auth/roles")>()),
}));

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
						tanggal: "2026-09-01",
						jenis: "MASUK",
						kategori: "Iuran",
						nominal: "100000",
						keterangan: "Iuran September",
						is_storno: "FALSE",
						_tercoret: "FALSE",
						// Kolom yang HARUS hilang di respons warga:
						dibuat_oleh: "ketua01@x.test",
						storno_untuk: "",
						ref_id_iuran: "I-9",
						_id_rt: "01",
						_nama_rt: "RT 01",
					},
				],
				ringkasan: { saldo: 100000, masuk: 100000, keluar: 0 },
			};
		},
	};
});

const { GET } = await import("@/app/api/v1/kas/publik/route");

const get = (qs = "") =>
	GET(new Request(`https://x.test/api/v1/kas/publik${qs}`));

describe("GET /api/v1/kas/publik — jalur warga", () => {
	it("warga RT 01 → 200 dengan angka buku kas", async () => {
		sesiAktif("warga01@x.test", "warga", "rt01");
		const res = await get();
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.error).toBeNull();
		expect(body.data.ringkasan).toEqual({
			saldo: 100000,
			masuk: 100000,
			keluar: 0,
		});
		expect(body.data.rows).toHaveLength(1);
	});

	it("kolom operasional DIBUANG di server, bukan disaring klien", async () => {
		sesiAktif("warga01@x.test", "warga", "rt01");
		const row = (await (await get()).json()).data.rows[0];
		// Kolom yang dilihat warga tetap ada:
		expect(row.id_kas).toBe("K1");
		expect(row.nominal).toBe("100000");
		expect(row.kategori).toBe("Iuran");
		// Yang tak ada gunanya bagi warga & membocorkan operasional:
		expect(row.dibuat_oleh).toBeUndefined();
		expect(row.storno_untuk).toBeUndefined();
		expect(row.ref_id_iuran).toBeUndefined();
		expect(row._id_rt).toBeUndefined();
		expect(row._nama_rt).toBeUndefined();
	});

	it("warga TIDAK bisa memilih RT lewat ?rt= (tenant dari sesi)", async () => {
		sesiAktif("warga01@x.test", "warga", "rt01");
		listKasTerakhir.mockClear();
		const res = await get("?rt=rt02");
		expect(res.status).toBe(200);
		// `listKas` hanya menerima bulan — RT datang dari konteks sesi, jadi
		// parameter RT tak punya jalur untuk mempengaruhi hasil.
		expect(listKasTerakhir).toHaveBeenCalledTimes(1);
	});

	it("?rt= masih diabaikan walau dicampur ?bulan=", async () => {
		// Warga RT 01 mencoba membaca buku RT 02 sambil memfilter bulan.
		// `bulan` SATU-SATUNYA parameter yang boleh sampai ke service.
		sesiAktif("warga01@x.test", "warga", "rt01");
		listKasTerakhir.mockClear();
		const res = await get("?rt=rt02&bulan=2026-09");
		expect(res.status).toBe(200);
		expect(listKasTerakhir).toHaveBeenCalledWith({ bulan: "2026-09" });
	});

	it("warga tanpa id_rt → 403 RT_BELUM_DIPILIH (bukan lihat semua RT)", async () => {
		sesiAktif("warga-tanpa-rt@x.test", "warga", null);
		const res = await get();
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RT_BELUM_DIPILIH");
	});

	it("superadmin tanpa id_rt → 403, BUKAN 500 (rute warga, bukan pengurus)", async () => {
		// Regresi nyata di produksi: `jangkauanSah` sengaja meloloskan superadmin
		// (untuk jalur pengurus), jadi rute ini lanjut memanggil `listKas()` tanpa
		// konteks tenant — melempar dan balas 500. Superadmin memakai
		// `/api/v1/kas`, bukan rute warga ini.
		sesiAktif("pengurus.contoh@uji.local", "superadmin", null);
		listKasTerakhir.mockClear();
		const res = await get();
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("RT_BELUM_DIPILIH");
		expect(listKasTerakhir).not.toHaveBeenCalled();
	});

	it("akun pending → 403 (belum warga sah)", async () => {
		sesi = {
			email: "baru@x.test",
			role: "warga",
			idRt: "rt01",
			status: "pending",
		};
		const res = await get();
		expect(res.status).toBe(403);
	});

	it("akun nonaktif → 403 (beku = tanpa akses)", async () => {
		sesi = {
			email: "beku@x.test",
			role: "warga",
			idRt: "rt01",
			status: "nonaktif",
		};
		const res = await get();
		expect(res.status).toBe(403);
		expect((await res.json()).error.code).toBe("AKUN_TIDAK_AKTIF");
	});

	it("tanpa sesi → 401", async () => {
		sesi = null;
		const res = await get();
		expect(res.status).toBe(401);
	});

	it("pengurus boleh memakai jalur ini juga (read-only, RT sendiri)", async () => {
		sesiAktif("ketua01@x.test", "ketua", "rt01");
		expect((await get()).status).toBe(200);
	});

	it("bulan diteruskan ke service", async () => {
		sesiAktif("warga01@x.test", "warga", "rt01");
		listKasTerakhir.mockClear();
		await get("?bulan=2026-08");
		expect(listKasTerakhir).toHaveBeenCalledWith({ bulan: "2026-08" });
	});

	it("filter jenis/kategori/rentang juga jalan untuk warga", async () => {
		sesiAktif("warga01@x.test", "warga", "rt01");
		listKasTerakhir.mockClear();
		await get(
			"?jenis=KELUAR&kategori=SOSIAL&dari=2026-08-01&sampai=2026-08-31",
		);
		expect(listKasTerakhir).toHaveBeenCalledWith({
			jenis: "KELUAR",
			kategori: "SOSIAL",
			dari: "2026-08-01",
			sampai: "2026-08-31",
		});
	});

	it("route ini READ-ONLY: hanya mengekspor GET", async () => {
		const mod = (await import("@/app/api/v1/kas/publik/route")) as Record<
			string,
			unknown
		>;
		expect(typeof mod.GET).toBe("function");
		expect(mod.POST).toBeUndefined();
		expect(mod.PATCH).toBeUndefined();
		expect(mod.PUT).toBeUndefined();
		expect(mod.DELETE).toBeUndefined();
	});
});
