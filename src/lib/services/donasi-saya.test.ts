import { describe, expect, it, vi } from "vitest";

/**
 * Riwayat donasi MILIK SENDIRI (§6.4) — jalur baca warga.
 *
 * Yang dijaga di sini adalah batas kepercayaan, bukan tampilan: kepemilikan
 * ditentukan email, dan bentuk yang keluar tetap publik (tanpa email pemberi).
 * Salah di sini = warga membaca riwayat donasi orang lain, atau email warga
 * bocor ke payload.
 */

type Row = Record<string, string>;

/** Sheet RT aktif untuk jalur satu-RT. */
let kontribusiSheet: Row[] = [];
/** Sheet kegiatan — dipakai tes yang lewat penulis asli (`catatKontribusi`). */
let donasiSheet: Row[] = [];
/** Sheet gabungan semua RT untuk mode "Semua RT". */
let kontribusiLintasRt: Row[] = [];

vi.mock("@/lib/sheets/repo", () => ({
	getAllOpsional: async (tab: string) =>
		tab === "donasi_kontribusi"
			? kontribusiSheet.map((r) => ({ ...r }))
			: tab === "donasi"
				? donasiSheet.map((r) => ({ ...r }))
				: [],
	pastikanTab: async () => {},
	pastikanKolom: async () => {},
	append: async (tab: string, row: Row) => {
		if (tab === "donasi") donasiSheet.push({ ...row });
		else kontribusiSheet.push({ ...row });
	},
	updateBy: async (tab: string, key: string, val: string, patch: Row) => {
		const target = tab === "donasi" ? donasiSheet : kontribusiSheet;
		const i = target.findIndex((r) => r[key] === val);
		if (i >= 0) target[i] = { ...target[i], ...patch };
		return target[i];
	},
	ConflictError: class extends Error {},
	NotFoundError: class extends Error {},
}));

vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async (tab: string) =>
		tab === "donasi_kontribusi"
			? kontribusiLintasRt.map((r) => ({ ...r }))
			: [],
}));

const { donasiMilikSaya, listKontribusiSaya, listKontribusiSayaLintasRt } =
	await import("@/lib/services/donasi");
const { aksiKontribusi, catatKontribusi } = await import(
	"@/lib/services/donasi-tulis"
);
const { kolomDonasiSaya, susunNotifikasi } = await import(
	"@/lib/services/notifikasi"
);

function kontribusi(over: Partial<Row> = {}): Row {
	return {
		id_kontribusi: "k1",
		id_donasi: "d1",
		id_rt: "rt01",
		tanggal: "2026-08-17",
		nominal: "50000",
		kode_unik: "23",
		nominal_transfer: "50023",
		metode_pembayaran: "TRANSFER_BANK",
		nama_pemberi: "Budi",
		tampilkan_nama: "TRUE",
		catatan_pemberi: "",
		status: "MENUNGGU",
		catatan_pengurus: "",
		storno_untuk: "",
		is_storno: "FALSE",
		dibuat_oleh: "warga@x.test",
		dibuat_pada: "2026-08-17T00:00:00.000Z",
		...over,
	};
}

/** Kegiatan DIBUKA — syarat `catatKontribusi` menerima klaim baru. */
function kegiatan(over: Partial<Row> = {}): Row {
	return {
		id_donasi: "d1",
		id_rt: "rt01",
		judul: "Bersih-bersih kampung",
		deskripsi: "",
		target: "1000000",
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

describe("donasiMilikSaya", () => {
	it("cocok walau beda besar-kecil huruf dan ada spasi", () => {
		expect(
			donasiMilikSaya(
				kontribusi({ dibuat_oleh: " Warga@X.test " }),
				"warga@x.test",
			),
		).toBe(true);
	});

	it("email lain BUKAN milik saya", () => {
		expect(
			donasiMilikSaya(
				kontribusi({ dibuat_oleh: "lain@x.test" }),
				"warga@x.test",
			),
		).toBe(false);
	});

	it("baris tanpa email (baris lama) tidak pernah dianggap milik siapa pun", () => {
		expect(donasiMilikSaya(kontribusi({ dibuat_oleh: "" }), "")).toBe(false);
		expect(
			donasiMilikSaya(kontribusi({ dibuat_oleh: "" }), "warga@x.test"),
		).toBe(false);
	});
});

describe("listKontribusiSaya", () => {
	it("hanya baris milik akun itu, dan tanpa email pemberi di hasilnya", async () => {
		kontribusiSheet = [
			kontribusi({ id_kontribusi: "k1" }),
			kontribusi({ id_kontribusi: "k2", dibuat_oleh: "lain@x.test" }),
		];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out.map((r) => r.id_kontribusi)).toEqual(["k1"]);
		expect(out[0].dibuat_oleh).toBeUndefined();
		expect(JSON.stringify(out)).not.toContain("x.test");
	});

	it("terbaru dulu", async () => {
		kontribusiSheet = [
			kontribusi({ id_kontribusi: "lama", tanggal: "2026-01-01" }),
			kontribusi({ id_kontribusi: "baru", tanggal: "2026-09-01" }),
		];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out.map((r) => r.id_kontribusi)).toEqual(["baru", "lama"]);
	});

	// Bug nyata (Udi 2026-09-24): beberapa donasi di HARI yang sama tampil
	// dengan urutan acak, karena `tanggal` cuma sampai hari dan serinya jatuh
	// ke urutan baris Sheets. `dibuat_pada` yang memecahnya.
	it("donasi di hari yang sama: yang paling baru dicatat di atas", async () => {
		kontribusiSheet = [
			kontribusi({
				id_kontribusi: "pagi",
				tanggal: "2026-09-01",
				dibuat_pada: "2026-09-01T01:00:00.000Z",
			}),
			kontribusi({
				id_kontribusi: "sore",
				tanggal: "2026-09-01",
				dibuat_pada: "2026-09-01T09:00:00.000Z",
			}),
		];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out.map((r) => r.id_kontribusi)).toEqual(["sore", "pagi"]);
	});

	it("tanggal tetap mengalahkan waktu catat", async () => {
		kontribusiSheet = [
			// Dicatat paling akhir, tapi tanggal transfernya paling lama.
			kontribusi({
				id_kontribusi: "lama",
				tanggal: "2026-01-01",
				dibuat_pada: "2026-09-30T23:00:00.000Z",
			}),
			kontribusi({
				id_kontribusi: "baru",
				tanggal: "2026-09-01",
				dibuat_pada: "2026-09-01T00:00:00.000Z",
			}),
		];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out.map((r) => r.id_kontribusi)).toEqual(["baru", "lama"]);
	});

	it("kode unik ikut — itu yang harus warga transfer", async () => {
		kontribusiSheet = [kontribusi()];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out[0].kode_unik).toBe("23");
		expect(out[0].nominal_transfer).toBe("50023");
	});

	it("baris yang sudah dikoreksi ditandai _tercoret, bukan disembunyikan", async () => {
		// Penulisan baris koreksi seperti yang BENAR-BENAR dihasilkan
		// `aksiKontribusi` (donasi-tulis.ts): `dibuat_oleh` = email PENGURUS yang
		// memverifikasi, bukan pemberi. Fixture yang memakai email pemberi di sini
		// membuat tes hijau di kode yang rusak (penanda dicari SETELAH penyaringan
		// kepemilikan, jadi baris koreksi pengurus sudah keburu terbuang).
		kontribusiSheet = [
			kontribusi({ id_kontribusi: "k1", status: "DIVERIFIKASI" }),
			kontribusi({
				id_kontribusi: "k2",
				status: "DIVERIFIKASI",
				is_storno: "TRUE",
				storno_untuk: "k1",
				catatan_pengurus: "ternyata bukan untuk kegiatan ini",
				dibuat_oleh: "ketua@x.test",
			}),
		];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out.find((r) => r.id_kontribusi === "k1")?._tercoret).toBe("TRUE");
		// Alasan koreksi ikut: baris stornonya milik pengurus, jadi ia TIDAK
		// muncul di riwayat warga — alasannya harus menempel ke baris aslinya.
		expect(out.find((r) => r.id_kontribusi === "k1")?._catatan_koreksi).toBe(
			"ternyata bukan untuk kegiatan ini",
		);
		// Hanya baris MILIK WARGA yang tampil, dan baris balik (storno) selalu
		// dibuang: menampilkannya menghitung nominal yang sama dua kali.
		expect(out.map((r) => r.id_kontribusi)).toEqual(["k1"]);
	});

	it("tiap baris ditandai milik_saya", async () => {
		kontribusiSheet = [kontribusi()];
		const out = await listKontribusiSaya("warga@x.test");
		expect(out[0].milik_saya).toBe("TRUE");
	});

	/**
	 * Lewat PENULIS ASLI, bukan fixture tangan: `catatKontribusi` menulis
	 * klaimnya, `aksiKontribusi` memverifikasi (pengurus lain — verifikasi diri
	 * dilarang) lalu mengoreksi.
	 *
	 * Skenarionya sengaja kasus yang lolos dari penyaringan berbasis
	 * kepemilikan: PENGURUS yang berdonasi mengoreksi donasinya SENDIRI, jadi
	 * baris baliknya ber-`dibuat_oleh` sama dengan email pemberi dan lolos
	 * `donasiMilikSaya`. Fixture tangan selalu memberi email BEDA di baris
	 * storno, jadi tes berbasis fixture hijau di kode yang salah.
	 */
	it("koreksi atas donasi pengurus SENDIRI tidak menampilkan nominal dua kali", async () => {
		kontribusiSheet = [];
		donasiSheet = [kegiatan()];
		const klaim = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-17",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"ketua@x.test",
		);
		await aksiKontribusi(
			klaim.id_kontribusi,
			{ aksi: "verifikasi" },
			"sekretaris@x.test",
		);
		await aksiKontribusi(
			klaim.id_kontribusi,
			{ aksi: "storno", catatan_pengurus: "ternyata bukan untuk kegiatan ini" },
			"ketua@x.test",
		);

		const out = await listKontribusiSaya("ketua@x.test");
		expect(out.map((r) => r.id_kontribusi)).toEqual([klaim.id_kontribusi]);
		expect(out[0]._tercoret).toBe("TRUE");
		expect(out[0]._catatan_koreksi).toBe("ternyata bukan untuk kegiatan ini");
		// Notifikasi: uang yang ditarik kembali tidak dikabarkan "sudah diterima".
		expect(kolomDonasiSaya(out)).toEqual([]);
	});

	// Ujung-ujungnya yang penting bagi warga: notifikasi. Jalur penuhnya diuji
	// (riwayat warga → kolomDonasiSaya → susunNotifikasi), bukan potongannya —
	// bug yang pernah lolos terjadi PERSIS di sambungan dua fungsi ini.
	it("donasi yang dikoreksi TIDAK dikabarkan 'sudah diterima'", async () => {
		kontribusiSheet = [
			kontribusi({ id_kontribusi: "k1", status: "DIVERIFIKASI" }),
			kontribusi({
				id_kontribusi: "k2",
				status: "DIVERIFIKASI",
				is_storno: "TRUE",
				storno_untuk: "k1",
				catatan_pengurus: "ternyata bukan untuk kegiatan ini",
				dibuat_oleh: "ketua@x.test",
			}),
		];
		const rows = await listKontribusiSaya("warga@x.test");
		const kabar = susunNotifikasi(
			{
				suratMenunggu: 0,
				aduanBaru: 0,
				pendaftarPending: 0,
				suratSaya: [],
				donasiSaya: kolomDonasiSaya(rows),
			},
			new Date("2026-08-30T10:00:00Z"),
		);
		expect(kabar).toEqual([]);
	});

	/**
	 * Lewat PENULIS ASLI, seperti kasus di atas. Yang dipatok: kabar "sudah
	 * diterima" diukur dari waktu KEPUTUSAN (`diverifikasi_pada`, cap waktu
	 * server), bukan dari `tanggal` yang warga ketik di formulir.
	 *
	 * Skenarionya yang lazim: warga mencatat donasi pada tanggal transfer, RT
	 * baru mencocokkan mutasinya saat rekap akhir bulan. Kalau jendela kabar
	 * dikur dari `tanggal`, keputusan hari ini atas transfer 40 hari lalu tidak
	 * pernah sampai ke warga.
	 */
	it("keputusan hari ini atas transfer lama tetap dikabarkan", async () => {
		kontribusiSheet = [];
		donasiSheet = [kegiatan()];
		const putus = new Date("2026-09-23T03:00:00Z");
		const klaim = await catatKontribusi(
			"d1",
			{
				tanggal: "2026-08-14",
				nominal: 50000,
				metode_pembayaran: "TRANSFER_BANK",
				tampilkan_nama: true,
			},
			"warga@x.test",
			new Date("2026-08-14T03:00:00Z"),
		);
		await aksiKontribusi(
			klaim.id_kontribusi,
			{ aksi: "verifikasi" },
			"ketua@x.test",
			putus,
		);

		const rows = await listKontribusiSaya("warga@x.test");
		expect(rows[0].diverifikasi_pada).toBe(putus.toISOString());
		const kabar = susunNotifikasi(
			{
				suratMenunggu: 0,
				aduanBaru: 0,
				pendaftarPending: 0,
				suratSaya: [],
				donasiSaya: kolomDonasiSaya(rows),
			},
			putus,
		);
		expect(kabar.map((n) => n.id)).toEqual([
			`donasi-terima-${klaim.id_kontribusi}`,
		]);
	});
});

describe("listKontribusiSayaLintasRt (mode Semua RT)", () => {
	it("menyaring email yang sama di seluruh RT", async () => {
		kontribusiLintasRt = [
			kontribusi({ id_kontribusi: "rt01", _id_rt: "01" }),
			kontribusi({
				id_kontribusi: "rt02-milikku",
				_id_rt: "02",
				dibuat_oleh: "warga@x.test",
			}),
			kontribusi({
				id_kontribusi: "rt02-oranglain",
				_id_rt: "02",
				dibuat_oleh: "lain@x.test",
			}),
		];
		const out = await listKontribusiSayaLintasRt("warga@x.test");
		expect(out.map((r) => r.id_kontribusi).sort()).toEqual([
			"rt01",
			"rt02-milikku",
		]);
	});
});
