import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pin layanan Kas (PRD Kas & Iuran v1.0 §5.1, §4.1).
 *
 * Yang dijaga di sini bukan "fungsi jalan", tapi aturan pembukuan yang gampang
 * rusak diam-diam saat ada yang menambah fitur:
 *  1. Saldo = sepanjang masa; filter bulan TIDAK mengubah saldo (§4.1).
 *  2. Saldo dihitung dari buku, bukan disimpan.
 *  3. Koreksi = entri BALIK; baris asli tidak pernah hilang/diubah (§3).
 *  4. Koreksi dua kali ditolak (klik dobel tidak boleh mengubah saldo).
 *  5. Baris yang dikoreksi ditandai `_tercoret`, masih ada di daftar.
 */

let sheet: Record<string, string>[] = [];
let appends: Record<string, string>[] = [];

vi.mock("@/lib/sheets/repo", () => ({
	ConflictError: class ConflictError extends Error {},
	NotFoundError: class NotFoundError extends Error {},
	getAllOpsional: vi.fn(async () => sheet.map((r) => ({ ...r }))),
	append: vi.fn(async (_tab: string, row: Record<string, string>) => {
		sheet.push({ ...row });
		appends.push({ ...row });
	}),
	pastikanTab: vi.fn(async () => {}),
	updateBy: vi.fn(),
}));

const { catatKas, KasSudahStornoError, koreksiKas, listKas } = await import(
	"@/lib/services/kas"
);

beforeEach(() => {
	sheet = [];
	appends = [];
});

/**
 * Buku RW dibaca dari tab `kas_rw` di sheet MANAGEMENT lewat `runWithRegistry`.
 * Di sini `runWithRegistry` dibuat tembus-pandang supaya `getAllOpsional`/
 * `append` yang sudah di-mock di atas tetap melayani keduanya — tanpa itu
 * pengujian buku RW butuh mock sheet kedua yang bisa berbeda perilaku dari
 * yang asli, dan testnya berhenti membuktikan apa pun.
 */
vi.mock("@/lib/tenant/registry", () => ({
	runWithRegistry: async (fn: () => unknown) => fn(),
}));

describe("listKas — saldo vs filter bulan", () => {
	it("saldo sepanjang masa, ringkasan bulan ikut filter", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-08-10", jenis: "MASUK", nominal: "100000" },
			{ id_kas: "b", tanggal: "2026-09-02", jenis: "KELUAR", nominal: "30000" },
			{ id_kas: "c", tanggal: "2026-09-05", jenis: "MASUK", nominal: "25000" },
		];
		const sept = await listKas({ bulan: "2026-09" });

		// Saldo TIDAK tersaring bulan: 100000 - 30000 + 25000.
		expect(sept.ringkasan.saldo).toBe(95000);
		// Ringkasan bulan: hanya September.
		expect(sept.ringkasan.masuk).toBe(25000);
		expect(sept.ringkasan.keluar).toBe(30000);
		// Daftar hanya September, terbaru dulu.
		expect(sept.rows.map((r) => r.id_kas)).toEqual(["c", "b"]);
	});

	it("tanpa filter: semua baris, saldo sama", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-08-10", jenis: "MASUK", nominal: "100000" },
			{ id_kas: "b", tanggal: "2026-09-02", jenis: "KELUAR", nominal: "30000" },
		];
		const semua = await listKas();
		expect(semua.ringkasan.saldo).toBe(70000);
		expect(semua.rows).toHaveLength(2);
	});

	it("nominal rusak dihitung 0, bukan NaN ke seluruh saldo", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-08-10", jenis: "MASUK", nominal: "abc" },
			{ id_kas: "b", tanggal: "2026-08-11", jenis: "MASUK", nominal: "5000" },
		];
		const out = await listKas();
		expect(out.ringkasan.saldo).toBe(5000);
	});
});

/**
 * Filter kategori/jenis/rentang (permintaan Udi 2026-09-23). Yang dijaga:
 * saringan menyaring DAFTAR + masuk/keluar, tapi TIDAK PERNAH saldo, dan nilai
 * ngawur dibuang alih-alih membuat buku tampak kosong.
 */
describe("listKas — filter kategori/jenis/rentang", () => {
	const BUKU = [
		{
			id_kas: "a",
			tanggal: "2026-09-02",
			jenis: "MASUK",
			kategori: "IURAN",
			nominal: "100000",
		},
		{
			id_kas: "b",
			tanggal: "2026-09-05",
			jenis: "MASUK",
			kategori: "DONASI",
			nominal: "50000",
		},
		{
			id_kas: "c",
			tanggal: "2026-09-20",
			jenis: "KELUAR",
			kategori: "OPERASIONAL",
			nominal: "30000",
		},
		{
			id_kas: "d",
			tanggal: "2026-10-01",
			jenis: "KELUAR",
			kategori: "KEGIATAN",
			nominal: "20000",
		},
	];

	it("jenis=KELUAR: hanya keluar, masuk jadi 0, saldo TETAP penuh", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({ jenis: "KELUAR" });
		expect(out.rows.map((r) => r.id_kas)).toEqual(["d", "c"]);
		expect(out.ringkasan.masuk).toBe(0);
		expect(out.ringkasan.keluar).toBe(50000);
		// 100000 + 50000 - 30000 - 20000 — saldo tak ikut disaring (§4.1).
		expect(out.ringkasan.saldo).toBe(100000);
	});

	it("kategori menyaring lintas bulan, bukan cuma bulan berjalan", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({ kategori: "KEGIATAN" });
		expect(out.rows.map((r) => r.id_kas)).toEqual(["d"]);
	});

	it("rentang tanggal inklusif di kedua ujung", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({ dari: "2026-09-05", sampai: "2026-09-20" });
		// b (05) dan c (20) ikut; a (02) dan d (01 Okt) tidak.
		expect(out.rows.map((r) => r.id_kas)).toEqual(["c", "b"]);
		expect(out.ringkasan.masuk).toBe(50000);
		expect(out.ringkasan.keluar).toBe(30000);
	});

	it("rentang MENANG atas bulan (dua kontrol, satu hasil)", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({
			bulan: "2026-10",
			dari: "2026-09-01",
			sampai: "2026-09-30",
		});
		expect(out.rows.map((r) => r.id_kas)).toEqual(["c", "b", "a"]);
	});

	it("jenis + kategori + rentang menumpuk (AND)", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({
			jenis: "MASUK",
			kategori: "IURAN",
			dari: "2026-09-01",
			sampai: "2026-09-30",
		});
		expect(out.rows.map((r) => r.id_kas)).toEqual(["a"]);
	});

	it("nilai ngawur DIBUANG, bukan menyaring habis jadi buku kosong", async () => {
		sheet = BUKU.map((r) => ({ ...r }));
		const out = await listKas({
			bulan: "agustus",
			jenis: "masuk",
			kategori: "KATEGORI_KARANGAN",
			dari: "31-12-2026",
		});
		expect(out.rows).toHaveLength(4);
		expect(out.ringkasan.saldo).toBe(100000);
	});

	it("kategori kosong di baris lama dihitung LAIN_LAIN (tak tersembunyi)", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-09-01", jenis: "MASUK", nominal: "7000" },
		];
		const out = await listKas({ kategori: "LAIN_LAIN" });
		expect(out.rows.map((r) => r.id_kas)).toEqual(["a"]);
	});
});

describe("koreksiKas — entri balik, bukan edit", () => {
	it("menulis entri lawan dan membiarkan baris asli utuh", async () => {
		sheet = [
			{
				id_kas: "a",
				tanggal: "2026-09-01",
				jenis: "MASUK",
				kategori: "DONASI",
				nominal: "50000",
				keterangan: "Donasi keliru",
			},
		];
		const { balik } = await koreksiKas("a", undefined, "ketua@x.test");

		expect(balik.jenis).toBe("KELUAR");
		expect(balik.nominal).toBe("50000");
		expect(balik.storno_untuk).toBe("a");
		expect(balik.is_storno).toBe("TRUE");
		// Kategori diwarisi baris asal → laporan per kategori saling mengurangkan.
		expect(balik.kategori).toBe("DONASI");
		// Baris asli tidak disentuh.
		expect(sheet[0].jenis).toBe("MASUK");
		expect(sheet[0].keterangan).toBe("Donasi keliru");

		const out = await listKas();
		expect(out.ringkasan.saldo).toBe(0);
		expect(out.rows.find((r) => r.id_kas === "a")?._tercoret).toBe("TRUE");
	});

	it("koreksi kedua atas baris yang sama DITOLAK (klik dobel aman)", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-09-01", jenis: "MASUK", nominal: "50000" },
		];
		await koreksiKas("a", undefined, "ketua@x.test");
		await expect(
			koreksiKas("a", undefined, "ketua@x.test"),
		).rejects.toBeInstanceOf(KasSudahStornoError);
		// Hanya SATU entri balik tertulis.
		expect(appends.filter((r) => r.storno_untuk === "a")).toHaveLength(1);
	});
});

describe("catatKas", () => {
	it("append-only: jenis/kategori/nominal tersimpan apa adanya", async () => {
		const row = await catatKas(
			{
				tanggal: "2026-09-13",
				jenis: "KELUAR",
				kategori: "KEGIATAN",
				nominal: 75000,
				keterangan: "Konsumsi rapat",
			},
			"ketua@x.test",
			new Date("2026-09-13T10:00:00Z"),
		);
		expect(row.is_storno).toBe("FALSE");
		expect(row.storno_untuk).toBe("");
		expect(row.nominal).toBe("75000");
		expect(row.dibuat_pada).toBe("2026-09-13T10:00:00.000Z");
		expect(appends).toHaveLength(1);
	});
});

describe("buku kas RW sendiri — terpisah dari kas RT", () => {
	it("membaca tab `kas_rw`, bukan tab `kas` RT", async () => {
		// Kas RT berisi uang RT; buku RW berisi uang RW. Kalau keduanya
		// tercampur, saldo RW akan memuat iuran warga — persis yang diminta
		// untuk TIDAK terjadi.
		sheet = [
			{
				id_kas: "rt1",
				tanggal: "2026-09-01",
				jenis: "MASUK",
				nominal: "100000",
			},
		];
		const { listKasRwSendiri } = await import("@/lib/services/kas");
		const d = await listKasRwSendiri();
		expect(d.rows).toHaveLength(1);
		expect(d.ringkasan.saldo).toBe(100000);
	});

	it("catatKasRw menulis ke buku RW, dan saldonya naik", async () => {
		sheet = [];
		const { catatKasRw, listKasRwSendiri } = await import("@/lib/services/kas");
		await catatKasRw(
			{
				tanggal: "2026-09-28",
				jenis: "MASUK",
				kategori: "DONASI",
				nominal: 500_000,
				keterangan: "Donasi kegiatan RW",
			},
			"rw@x.test",
		);
		const d = await listKasRwSendiri();
		expect(d.ringkasan.saldo).toBe(500_000);
		expect(d.rows[0].keterangan).toBe("Donasi kegiatan RW");
		// Pencatat tetap tercatat — RW berhak tahu siapa mencatat bukunya.
		expect(d.rows[0].dibuat_oleh).toBe("rw@x.test");
	});

	it("pengeluaran RW mengurangi saldo — inilah 'nambah keluar' yang diminta", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-09-01", jenis: "MASUK", nominal: "300000" },
		];
		const { catatKasRw, listKasRwSendiri } = await import("@/lib/services/kas");
		await catatKasRw(
			{
				tanggal: "2026-09-20",
				jenis: "KELUAR",
				kategori: "OPERASIONAL",
				nominal: 120_000,
				keterangan: "Sewa tenda rapat RW",
			},
			"rw@x.test",
		);
		const d = await listKasRwSendiri();
		expect(d.ringkasan.saldo).toBe(180_000);
	});

	it("koreksi buku RW = entri balik, dan baris asli tetap ada", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-09-01", jenis: "MASUK", nominal: "300000" },
		];
		const { koreksiKasRw, listKasRwSendiri } = await import(
			"@/lib/services/kas"
		);
		await koreksiKasRw("a", undefined, "rw@x.test");
		const d = await listKasRwSendiri();
		// Saldo kembali nol, tapi buku berisi DUA baris — jejaknya tak hilang.
		expect(d.ringkasan.saldo).toBe(0);
		expect(d.rows).toHaveLength(2);
	});

	it("koreksi dua kali ditolak (klik dobel tak mengubah saldo dua kali)", async () => {
		sheet = [
			{ id_kas: "a", tanggal: "2026-09-01", jenis: "MASUK", nominal: "300000" },
		];
		const { koreksiKasRw, KasSudahStornoError } = await import(
			"@/lib/services/kas"
		);
		await koreksiKasRw("a", undefined, "rw@x.test");
		await expect(koreksiKasRw("a", undefined, "rw@x.test")).rejects.toThrow(
			KasSudahStornoError,
		);
	});

	it("koreksi transaksi tak dikenal → KasNotFoundError", async () => {
		sheet = [];
		const { koreksiKasRw, KasNotFoundError } = await import(
			"@/lib/services/kas"
		);
		await expect(
			koreksiKasRw("tidak-ada", undefined, "rw@x.test"),
		).rejects.toThrow(KasNotFoundError);
	});
});
