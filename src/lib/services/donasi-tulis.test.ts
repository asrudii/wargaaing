import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Perilaku lapisan tulis & baca donasi, dengan repo sheet DI-MOCK.
 *
 * Sengaja tidak menyentuh spreadsheet: aturan repo melarang mengubah skema/tab
 * produksi, dan tab `kas` tidak boleh tersentuh sama sekali. Yang diuji di sini
 * aturan yang tidak terlihat dari tipe:
 *  1. `id_rt` selalu dari argumen pemanggil (sesi), tidak pernah dari body.
 *  2. Kontribusi lahir MENUNGGU, apa pun isi input.
 *  3. Pengurus tidak bisa memverifikasi kontribusinya sendiri.
 *  4. Donasi ditutup/lewat tenggat menolak kontribusi baru.
 *  5. Koreksi = entri balik; dobel koreksi ditolak; status non-MENUNGGU ditolak.
 *  6. Konflik versi dari repo jadi DonasiKonflikError (409), bukan error mentah.
 *  7. Tulis ke tab `kas` tidak pernah terjadi (uang donasi terpisah, §9.3).
 */

type Row = Record<string, string>;

let donasiSheet: Row[] = [];
let kontribusiSheet: Row[] = [];
let appends: { tab: string; row: Row }[] = [];
/** Versi yang diharapkan updateBy; null = tak pernah dipanggil. */
let expectVersion: string | undefined | null = null;
const append = vi.fn();

class ConflictError extends Error {}
class NotFoundError extends Error {}

vi.mock("@/lib/sheets/repo", () => ({
	ConflictError,
	NotFoundError,
	getAllOpsional: vi.fn(async (tab: string) =>
		tab === "donasi"
			? donasiSheet.map((r) => ({ ...r }))
			: kontribusiSheet.map((r) => ({ ...r })),
	),
	append: vi.fn(async (tab: string, row: Row) => {
		appends.push({ tab, row: { ...row } });
		if (tab === "donasi") donasiSheet.push({ ...row });
		else kontribusiSheet.push({ ...row });
	}),
	pastikanTab: vi.fn(async () => {}),
	pastikanKolom: vi.fn(async () => {}),
	updateBy: vi.fn(
		async (
			tab: string,
			idCol: string,
			id: string,
			patch: Row,
			exp?: string,
		) => {
			expectVersion = exp;
			if (exp !== undefined) {
				const cur = donasiSheet.find((r) => r[idCol] === id);
				if (cur && cur.diperbarui_pada !== exp)
					throw new ConflictError("berubah");
			}
			const target = tab === "donasi" ? donasiSheet : kontribusiSheet;
			const idx = target.findIndex((r) => r[idCol] === id);
			if (idx === -1) throw new NotFoundError("tidak ada");
			target[idx] = { ...target[idx], ...patch };
			return { ...target[idx] };
		},
	),
}));

const {
	aksiKontribusi,
	buatDonasi,
	catatKontribusi,
	listKontribusi,
	pilihKodeUnik,
	ubahDonasi,
	KontribusiStatusError,
	KontribusiSudahStornoError,
	KontribusiVerifikatorSendiriError,
	DonasiDitutupError,
	DonasiKonflikError,
	DonasiNotFoundError,
	KONTRIBUSI_HEADERS,
} = await import("@/lib/services/donasi-tulis");
const { DONASI_HEADERS } = await import("@/lib/services/donasi");
const { KODE_UNIK_MAKS, KODE_UNIK_MIN } = await import("@/lib/schemas/donasi");
const { pastikanKolom, pastikanTab } = vi.mocked(
	await import("@/lib/sheets/repo"),
);

function donasiRow(over: Partial<Row> = {}): Row {
	return {
		id_donasi: "d1",
		id_rt: "rt01",
		judul: "Donasi 17 Agustus",
		deskripsi: "",
		target: "5000000",
		tenggat: "",
		bank_tujuan: "BCA",
		nomor_tujuan: "123",
		kontak_penanggung_jawab: "",
		status: "DIBUKA",
		dibuat_oleh: "ketua@x.test",
		dibuat_pada: "2026-08-01T00:00:00.000Z",
		diperbarui_pada: "2026-08-01T00:00:00.000Z",
		...over,
	};
}

function kontribusiRow(over: Partial<Row> = {}): Row {
	return {
		id_kontribusi: "k1",
		id_donasi: "d1",
		id_rt: "rt01",
		tanggal: "2026-08-17",
		nominal: "100000",
		metode_pembayaran: "TRANSFER_BANK",
		nama_pemberi: "Budi",
		tampilkan_nama: "TRUE",
		catatan_pemberi: "",
		status: "MENUNGGU",
		catatan_pengurus: "",
		diverifikasi_oleh: "",
		diverifikasi_pada: "",
		bukti_pembayaran: "",
		storno_untuk: "",
		is_storno: "FALSE",
		dibuat_oleh: "warga@x.test",
		dibuat_pada: "2026-08-17T00:00:00.000Z",
		...over,
	};
}

beforeEach(() => {
	donasiSheet = [donasiRow()];
	kontribusiSheet = [];
	appends = [];
	expectVersion = null;
	append.mockClear();
	pastikanKolom.mockClear();
	pastikanTab.mockClear();
});

describe("catatKontribusi — metode pembayaran", () => {
	it("metode dari input tersimpan apa adanya", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TUNAI",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(row.metode_pembayaran).toBe("TUNAI");
	});

	it("kolom metode dipastikan ada di tab yang sudah hidup", async () => {
		// Tab `donasi_kontribusi` sudah dibuat sebelum fitur ini ada. `pastikanTab`
		// TIDAK menambah kolom ke tab yang sudah berisi, dan `append` membuang
		// kunci tanpa kolom tanpa error — jadi tanpa `pastikanKolom` metodenya
		// hilang senyap di setiap RT yang sudah jalan.
		await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "EWALLET",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(pastikanKolom).toHaveBeenCalledWith(
			"donasi_kontribusi",
			KONTRIBUSI_HEADERS,
		);
		expect(KONTRIBUSI_HEADERS).toContain("metode_pembayaran");
	});

	it("entri balik (storno) mewarisi metode baris aslinya", async () => {
		kontribusiSheet = [
			kontribusiRow({ status: "DIVERIFIKASI", metode_pembayaran: "TUNAI" }),
		];
		const balik = await aksiKontribusi(
			"k1",
			{ aksi: "storno" },
			"ketua@x.test",
		);
		expect(balik.metode_pembayaran).toBe("TUNAI");
	});

	it("verifikasi & tolak tetap jalan dengan metode terisi", async () => {
		kontribusiSheet = [kontribusiRow({ metode_pembayaran: "EWALLET" })];
		const ok = await aksiKontribusi(
			"k1",
			{ aksi: "verifikasi" },
			"ketua@x.test",
		);
		expect(ok.status).toBe("DIVERIFIKASI");
		// Metode tidak boleh hilang/berubah karena aksi pengurus.
		expect(ok.metode_pembayaran).toBe("EWALLET");

		kontribusiSheet = [kontribusiRow({ metode_pembayaran: "EWALLET" })];
		const tolak = await aksiKontribusi(
			"k1",
			{ aksi: "tolak", catatan_pengurus: "tidak ada di mutasi" },
			"ketua@x.test",
		);
		expect(tolak.status).toBe("DITOLAK");
		expect(tolak.metode_pembayaran).toBe("EWALLET");
	});
});

describe("catatKontribusi", () => {
	it("selalu lahir MENUNGGU walau nominal besar", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 10_000_000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(row.status).toBe("MENUNGGU");
		expect(row.nominal).toBe("10000000");
		expect(row.nama_pemberi).toBe("");
	});

	it("id_rt diambil dari donasi, bukan dari input", async () => {
		// Input tidak punya field id_rt sama sekali; kalau kode mengambilnya dari
		// klien, baris akan kosong.
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(row.id_rt).toBe("rt01");
	});

	it("tampilkan_nama=false disimpan sebagai FALSE", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: false,
			},
			"warga@x.test",
		);
		expect(row.tampilkan_nama).toBe("FALSE");
	});

	it("mencatat email pemberi walau anonim", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: false,
			},
			"warga@x.test",
		);
		expect(row.dibuat_oleh).toBe("warga@x.test");
	});

	it("donasi tidak ada -> DonasiNotFoundError", async () => {
		await expect(
			catatKontribusi(
				"tidak-ada",
				{
					tanggal: "2026-08-17",
					nominal: 1000,
					metode_pembayaran: "TRANSFER_BANK",
					tampilkan_nama: true,
				},
				"w@x.test",
			),
		).rejects.toBeInstanceOf(DonasiNotFoundError);
	});

	it("donasi DITUTUP menolak kontribusi baru", async () => {
		donasiSheet = [donasiRow({ status: "DITUTUP" })];
		await expect(
			catatKontribusi(
				"d1",
				{
					tanggal: "2026-08-17",
					nominal: 1000,
					metode_pembayaran: "TRANSFER_BANK",
					tampilkan_nama: true,
				},
				"w@x.test",
			),
		).rejects.toBeInstanceOf(DonasiDitutupError);
	});

	it("tenggat lewat menolak kontribusi baru", async () => {
		donasiSheet = [donasiRow({ tenggat: "2020-01-01" })];
		await expect(
			catatKontribusi(
				"d1",
				{
					tanggal: "2026-08-17",
					nominal: 1000,
					metode_pembayaran: "TRANSFER_BANK",
					tampilkan_nama: true,
				},
				"w@x.test",
			),
		).rejects.toBeInstanceOf(DonasiDitutupError);
	});

	it("tidak pernah menulis ke tab kas (uang donasi terpisah)", async () => {
		await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(appends.map((a) => a.tab)).toEqual(["donasi_kontribusi"]);
	});
});

describe("catatKontribusi — kode unik", () => {
	it("transfer dapat kode unik 3 digit + nominal_transfer = nominal + kode", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		const kode = Number(row.kode_unik);
		expect(Number.isInteger(kode)).toBe(true);
		expect(kode).toBeGreaterThanOrEqual(KODE_UNIK_MIN);
		expect(kode).toBeLessThanOrEqual(KODE_UNIK_MAKS);
		expect(row.nominal_transfer).toBe(String(50000 + kode));
		// Yang disimpan sebagai nominal tetap nominal DASAR — kode unik penanda,
		// bukan uang tambahan.
		expect(row.nominal).toBe("50000");
	});

	it("TUNAI tidak dapat kode unik — tak ada mutasi untuk dicocokkan", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TUNAI",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(row.kode_unik).toBe("");
		expect(row.nominal_transfer).toBe("");
	});

	it("QRIS_STATIS dapat kode unik seperti transfer bank", async () => {
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "QRIS_STATIS",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(Number(row.kode_unik)).toBeGreaterThanOrEqual(KODE_UNIK_MIN);
	});

	it("tidak menabrak kode klaim MENUNGGU lain di kegiatan yang sama", async () => {
		// Seluruh ruang terpakai kecuali 777: hasilnya HARUS 777, bukan acak.
		const kodeTerpakai = [];
		for (let k = KODE_UNIK_MIN; k <= KODE_UNIK_MAKS; k += 1) {
			if (k !== 777) kodeTerpakai.push(k);
		}
		kontribusiSheet = kodeTerpakai.map((kode, i) =>
			kontribusiRow({
				id_kontribusi: `k${i}`,
				status: "MENUNGGU",
				kode_unik: String(kode),
			}),
		);
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(row.kode_unik).toBe("777");
	});

	it("kegiatan LAIN tidak menghalangi kode yang sama", async () => {
		// Kode 123 dipakai kegiatan d2. Klaim untuk d1 harus tetap boleh pakai 123
		// — yang dicocokkan pengurus adalah mutasi per kegiatan.
		kontribusiSheet = [
			kontribusiRow({
				id_kontribusi: "lain",
				id_donasi: "d2",
				status: "MENUNGGU",
				kode_unik: "123",
			}),
		];
		const terpakai = new Set<number>();
		for (let i = 0; i < 50; i += 1) {
			const row = await catatKontribusi(
				"d1",
				{
					tanggal: "2026-08-17",
					nominal: 1000,
					metode_pembayaran: "TRANSFER_BANK",
					tampilkan_nama: true,
				},
				"warga@x.test",
			);
			expect(row.kode_unik).not.toBe("");
			terpakai.add(Number(row.kode_unik));
		}
		// 50 klaim berurutan → 50 kode berbeda, tidak ada tabrakan.
		expect(terpakai.size).toBe(50);
	});

	it("kehabisan kode tidak menolak donasi warga", async () => {
		// Seluruh 900 kode terpakai. Donasi warga TIDAK boleh gagal hanya karena
		// kehabisan kode — pencocokan kembali ke tebakan, tapi uangnya tetap
		// tercatat.
		kontribusiSheet = Array.from({ length: 900 }, (_, i) =>
			kontribusiRow({
				id_kontribusi: `k${i}`,
				status: "MENUNGGU",
				kode_unik: String(100 + i),
			}),
		);
		const row = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(Number(row.kode_unik)).toBeGreaterThanOrEqual(KODE_UNIK_MIN);
		expect(row.status).toBe("MENUNGGU");
	});

	it("kolom kode_unik & nominal_transfer dipastikan ada di tab yang sudah hidup", async () => {
		await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
		);
		expect(KONTRIBUSI_HEADERS).toContain("kode_unik");
		expect(KONTRIBUSI_HEADERS).toContain("nominal_transfer");
	});

	it("entri balik (storno) mewarisi kode unik + nominal transfer aslinya", async () => {
		kontribusiSheet = [
			kontribusiRow({
				status: "DIVERIFIKASI",
				kode_unik: "23",
				nominal_transfer: "100023",
			}),
		];
		const balik = await aksiKontribusi(
			"k1",
			{ aksi: "storno" },
			"ketua@x.test",
		);
		expect(balik.kode_unik).toBe("23");
		expect(balik.nominal_transfer).toBe("100023");
	});
});

describe("pilihKodeUnik", () => {
	it("selalu di rentang 100–999 dan tidak memakai kode terpakai", () => {
		const terpakai = new Set<number>([100, 500, 999]);
		for (let i = 0; i < 200; i += 1) {
			const kode = pilihKodeUnik(terpakai);
			expect(kode).toBeGreaterThanOrEqual(KODE_UNIK_MIN);
			expect(kode).toBeLessThanOrEqual(KODE_UNIK_MAKS);
			expect(terpakai.has(kode)).toBe(false);
		}
	});

	it("ruang penuh: tetap mengembalikan kode, bukan melempar", () => {
		const penuh = new Set<number>();
		for (let i = KODE_UNIK_MIN; i <= KODE_UNIK_MAKS; i += 1) penuh.add(i);
		const kode = pilihKodeUnik(penuh);
		expect(kode).toBeGreaterThanOrEqual(KODE_UNIK_MIN);
		expect(kode).toBeLessThanOrEqual(KODE_UNIK_MAKS);
	});
});

describe("aksiKontribusi — verifikasi & tolak", () => {
	it("pengurus memverifikasi kontribusi warga", async () => {
		kontribusiSheet = [kontribusiRow()];
		const row = await aksiKontribusi(
			"k1",
			{ aksi: "verifikasi" },
			"ketua@x.test",
		);
		expect(row.status).toBe("DIVERIFIKASI");
		expect(row.diverifikasi_oleh).toBe("ketua@x.test");
	});

	it("PENGURUS TIDAK BOLEH memverifikasi kontribusinya sendiri", async () => {
		kontribusiSheet = [kontribusiRow({ dibuat_oleh: "ketua@x.test" })];
		await expect(
			aksiKontribusi("k1", { aksi: "verifikasi" }, "ketua@x.test"),
		).rejects.toBeInstanceOf(KontribusiVerifikatorSendiriError);
	});

	it("pengurus juga tidak boleh MENOLAK kontribusinya sendiri", async () => {
		kontribusiSheet = [kontribusiRow({ dibuat_oleh: "ketua@x.test" })];
		await expect(
			aksiKontribusi(
				"k1",
				{ aksi: "tolak", catatan_pengurus: "salah" },
				"ketua@x.test",
			),
		).rejects.toBeInstanceOf(KontribusiVerifikatorSendiriError);
	});

	it("baris yang sudah DIVERIFIKASI tidak bisa diverifikasi lagi", async () => {
		kontribusiSheet = [kontribusiRow({ status: "DIVERIFIKASI" })];
		await expect(
			aksiKontribusi("k1", { aksi: "verifikasi" }, "ketua@x.test"),
		).rejects.toBeInstanceOf(KontribusiStatusError);
	});

	it("menolak menyimpan alasan", async () => {
		kontribusiSheet = [kontribusiRow()];
		const row = await aksiKontribusi(
			"k1",
			{ aksi: "tolak", catatan_pengurus: "Transfer tidak ditemukan" },
			"ketua@x.test",
		);
		expect(row.status).toBe("DITOLAK");
		expect(row.catatan_pengurus).toBe("Transfer tidak ditemukan");
	});

	it("kontribusi tidak ada -> KontribusiNotFoundError", async () => {
		await expect(
			aksiKontribusi("tidak-ada", { aksi: "verifikasi" }, "ketua@x.test"),
		).rejects.toMatchObject({ name: "Error" });
	});
});

describe("aksiKontribusi — storno", () => {
	it("koreksi menambah entri BALIK, baris asli tidak berubah", async () => {
		kontribusiSheet = [kontribusiRow({ status: "DIVERIFIKASI" })];
		const balik = await aksiKontribusi(
			"k1",
			{ aksi: "storno" },
			"ketua@x.test",
		);

		expect(balik.is_storno).toBe("TRUE");
		expect(balik.storno_untuk).toBe("k1");
		expect(balik.status).toBe("DIVERIFIKASI");
		// Baris asli tetap ada dan tetap DIVERIFIKASI.
		const asli = kontribusiSheet.find((r) => r.id_kontribusi === "k1");
		expect(asli?.status).toBe("DIVERIFIKASI");
	});

	it("koreksi hanya untuk yang sudah DIVERIFIKASI", async () => {
		kontribusiSheet = [kontribusiRow({ status: "MENUNGGU" })];
		await expect(
			aksiKontribusi("k1", { aksi: "storno" }, "ketua@x.test"),
		).rejects.toBeInstanceOf(KontribusiStatusError);
	});

	it("koreksi dobel ditolak (klik dobel tidak boleh mengubah uang)", async () => {
		kontribusiSheet = [
			kontribusiRow({ status: "DIVERIFIKASI" }),
			kontribusiRow({
				id_kontribusi: "k2",
				status: "DIVERIFIKASI",
				is_storno: "TRUE",
				storno_untuk: "k1",
			}),
		];
		await expect(
			aksiKontribusi("k1", { aksi: "storno" }, "ketua@x.test"),
		).rejects.toBeInstanceOf(KontribusiSudahStornoError);
	});

	it("storno pengurus sendiri DIIZINKAN (koreksi kesalahan sendiri)", async () => {
		kontribusiSheet = [
			kontribusiRow({ status: "DIVERIFIKASI", dibuat_oleh: "ketua@x.test" }),
		];
		const balik = await aksiKontribusi(
			"k1",
			{ aksi: "storno" },
			"ketua@x.test",
		);
		expect(balik.is_storno).toBe("TRUE");
	});
});

describe("ubahDonasi", () => {
	it("mengubah target dan menaikkan versi", async () => {
		const row = await ubahDonasi(
			"d1",
			{ target: 7000000, diperbarui_pada: "2026-08-01T00:00:00.000Z" },
			"rt01",
			new Date("2026-08-20T00:00:00.000Z"),
		);
		expect(row.target).toBe("7000000");
		expect(row.diperbarui_pada).toBe("2026-08-20T00:00:00.000Z");
		// Versi yang dilihat klien BENAR-BENAR diteruskan ke repo sebagai
		// pengunci; tanpa ini optimistic lock diam-diam tidak bekerja.
		expect(expectVersion).toBe("2026-08-01T00:00:00.000Z");
	});

	it("versi basi -> DonasiKonflikError (409), bukan error mentah", async () => {
		await expect(
			ubahDonasi("d1", { target: 1, diperbarui_pada: "versi-lama" }, "rt01"),
		).rejects.toBeInstanceOf(DonasiKonflikError);
	});

	it("donasi RT lain -> 404, bukan 403 (keberadaan tidak bocor)", async () => {
		await expect(
			ubahDonasi("d1", { target: 1 }, "rt99"),
		).rejects.toBeInstanceOf(DonasiNotFoundError);
	});

	it("menutup donasi tidak menyentuh kontribusi", async () => {
		kontribusiSheet = [kontribusiRow()];
		await ubahDonasi("d1", { status: "DITUTUP" }, "rt01");
		expect(kontribusiSheet[0].status).toBe("MENUNGGU");
		// Masih boleh diverifikasi setelah ditutup — uang yang sudah masuk harus
		// tetap bisa dicatat.
		const row = await aksiKontribusi(
			"k1",
			{ aksi: "verifikasi" },
			"ketua@x.test",
		);
		expect(row.status).toBe("DIVERIFIKASI");
	});
});

describe("listKontribusi", () => {
	it("baris yang dikoreksi ditandai _tercoret, bukan disembunyikan", async () => {
		kontribusiSheet = [
			kontribusiRow({ status: "DIVERIFIKASI" }),
			kontribusiRow({
				id_kontribusi: "k2",
				status: "DIVERIFIKASI",
				is_storno: "TRUE",
				storno_untuk: "k1",
			}),
		];
		const rows = await listKontribusi("d1", "rt01");
		const k1 = rows.find((r) => r.id_kontribusi === "k1");
		expect(k1?._tercoret).toBe("TRUE");
		expect(rows).toHaveLength(2);
	});

	it("donasi RT lain -> DonasiNotFoundError", async () => {
		await expect(listKontribusi("d1", "rt99")).rejects.toBeInstanceOf(
			DonasiNotFoundError,
		);
	});
});

describe("buatDonasi — kolom baru di tab yang sudah hidup", () => {
	it("kolom bank_tujuan & nomor_tujuan dipastikan ada", async () => {
		// Tab `donasi` sudah hidup di RT 01 SEBELUM kolom bank/nomor dipecah
		// (header-nya berakhir di `diperbarui_pada`, masih ada `rekening_tujuan`).
		// `pastikanTab` TIDAK menambah kolom ke tab yang sudah berisi, dan
		// `append` membuang kunci tanpa kolom TANPA error
		// (`headers.map(h => record[h] ?? "")`). Akibatnya pengurus mengisi
		// rekening di form, tersimpan "sukses" dengan `diperbarui_pada` baru,
		// tapi nilainya lenyap di sheet — dan modal warga tetap bilang
		// "Pengurus belum mencantumkan tujuan transfer".
		await buatDonasi(
			{
				judul: "Perbaikan Masjid",
				target: 1000000,
				bank_tujuan: "Mandiri",
				nomor_tujuan: "10249081209",
			},
			"rt01",
			"ketua@x.test",
		);
		expect(pastikanKolom).toHaveBeenCalledWith("donasi", DONASI_HEADERS);
		expect(DONASI_HEADERS).toContain("bank_tujuan");
		expect(DONASI_HEADERS).toContain("nomor_tujuan");
	});
});
