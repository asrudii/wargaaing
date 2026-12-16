import { describe, expect, it } from "vitest";
import {
	bolehUbahStatusKontribusi,
	donasiCreateSchema,
	donasiUpdateSchema,
	KODE_UNIK_MAKS,
	KODE_UNIK_MIN,
	kontribusiAksiSchema,
	kontribusiCreateSchema,
	METODE_PEMBAYARAN,
	NAMA_ANONIM,
	pakaiKodeUnik,
} from "@/lib/schemas/donasi";
import {
	DonasiDitutupError,
	hitungTerkumpul,
	kodeUnikTerpakai,
	periksaBolehTerimaDonasi,
	proyeksiKontribusiPublik,
} from "@/lib/services/donasi";
import type { Row } from "@/lib/sheets/repo";

/**
 * Invarian uang donasi. Bagian yang paling mahal kalau salah adalah
 * `hitungTerkumpul` — angka yang salah di sini langsung dilihat warga.
 */

function k(over: Partial<Row> = {}): Row {
	return {
		id_kontribusi: "k1",
		id_donasi: "d1",
		tanggal: "2026-08-17",
		nominal: "100000",
		nama_pemberi: "Budi",
		tampilkan_nama: "TRUE",
		status: "DIVERIFIKASI",
		storno_untuk: "",
		is_storno: "FALSE",
		...over,
	};
}

describe("hitungTerkumpul", () => {
	it("menghitung hanya kontribusi DIVERIFIKASI", () => {
		const hasil = hitungTerkumpul([
			k({ nominal: "100000" }),
			k({ id_kontribusi: "k2", nominal: "50000", status: "MENUNGGU" }),
			k({ id_kontribusi: "k3", nominal: "70000", status: "DITOLAK" }),
		]);
		expect(hasil.terkumpul).toBe(100000);
		expect(hasil.jumlah).toBe(1);
	});

	it("uang MENUNGGU tidak menggelembungkan progres", () => {
		const hasil = hitungTerkumpul([k({ nominal: "10", status: "MENUNGGU" })]);
		expect(hasil.terkumpul).toBe(0);
	});

	it("storno MENGURANGI nominal", () => {
		const hasil = hitungTerkumpul([
			k({ nominal: "100000" }),
			k({
				id_kontribusi: "k2",
				nominal: "100000",
				is_storno: "TRUE",
				storno_untuk: "k1",
			}),
		]);
		expect(hasil.terkumpul).toBe(0);
	});

	it("baris yang sudah dikoreksi TIDAK dihitung dua kali", () => {
		// k1 dikoreksi oleh k2. Kalau k1 tetap dihitung, uang 100rb hilang dua
		// kali (100 - 100 - 100 = -100) alih-alih nol.
		const rows = [
			k({ nominal: "100000" }),
			k({
				id_kontribusi: "k2",
				nominal: "100000",
				is_storno: "TRUE",
				storno_untuk: "k1",
			}),
		];
		const denganTanda = rows.map((r) =>
			r.id_kontribusi === "k1" ? { ...r, _tercoret: "TRUE" } : r,
		);
		expect(hitungTerkumpul(denganTanda).terkumpul).toBe(0);
	});

	it("tidak pernah negatif walau buku kacau", () => {
		const hasil = hitungTerkumpul([
			k({ nominal: "5000", is_storno: "TRUE", storno_untuk: "tidak-ada" }),
		]);
		expect(hasil.terkumpul).toBe(0);
	});

	it("nominal rusak dihitung 0, bukan NaN", () => {
		const hasil = hitungTerkumpul([
			k({ nominal: "abc" }),
			k({ id_kontribusi: "k2", nominal: "" }),
		]);
		expect(hasil.terkumpul).toBe(0);
		expect(Number.isNaN(hasil.terkumpul)).toBe(false);
	});

	it("menjumlahkan beberapa donasi dengan benar", () => {
		const hasil = hitungTerkumpul([
			k({ nominal: "50000" }),
			k({ id_kontribusi: "k2", nominal: "25000" }),
			k({ id_kontribusi: "k3", nominal: "1000" }),
		]);
		expect(hasil.terkumpul).toBe(76000);
		expect(hasil.jumlah).toBe(3);
	});
});

describe("periksaBolehTerimaDonasi", () => {
	it("menolak donasi yang sudah DITUTUP", () => {
		expect(() =>
			periksaBolehTerimaDonasi(
				{ status: "DITUTUP", tenggat: "" },
				"2026-08-17",
			),
		).toThrow(DonasiDitutupError);
	});

	it("menolak donasi yang lewat tenggat", () => {
		expect(() =>
			periksaBolehTerimaDonasi(
				{ status: "DIBUKA", tenggat: "2026-08-01" },
				"2026-08-17",
			),
		).toThrow(DonasiDitutupError);
	});

	it("menerima donasi DIBUKA tanpa tenggat", () => {
		expect(() =>
			periksaBolehTerimaDonasi({ status: "DIBUKA", tenggat: "" }, "2026-08-17"),
		).not.toThrow();
	});

	it("menerima donasi yang tenggatnya HARI INI", () => {
		expect(() =>
			periksaBolehTerimaDonasi(
				{ status: "DIBUKA", tenggat: "2026-08-17" },
				"2026-08-17",
			),
		).not.toThrow();
	});
});

describe("bolehUbahStatusKontribusi", () => {
	it("hanya MENUNGGU yang boleh berpindah", () => {
		expect(bolehUbahStatusKontribusi("MENUNGGU", "DIVERIFIKASI")).toBe(true);
		expect(bolehUbahStatusKontribusi("MENUNGGU", "DITOLAK")).toBe(true);
		expect(bolehUbahStatusKontribusi("DIVERIFIKASI", "DITOLAK")).toBe(false);
		expect(bolehUbahStatusKontribusi("DITOLAK", "DIVERIFIKASI")).toBe(false);
	});
});

describe("proyeksiKontribusiPublik", () => {
	it("nama yang anonim menjadi Hamba Allah", () => {
		const out = proyeksiKontribusiPublik([
			k({ nama_pemberi: "Siti", tampilkan_nama: "FALSE" }),
		]);
		expect(out[0].nama_pemberi).toBe(NAMA_ANONIM);
	});

	it("tidak membocorkan email pemberi ke jalur warga", () => {
		const out = proyeksiKontribusiPublik([
			k({ dibuat_oleh: "warga@x.test", diverifikasi_oleh: "ketua@x.test" }),
		]);
		expect(out[0].dibuat_oleh).toBeUndefined();
		expect(out[0].diverifikasi_oleh).toBeUndefined();
		expect(JSON.stringify(out)).not.toContain("x.test");
	});

	it("nama yang tampil dibiarkan apa adanya", () => {
		const out = proyeksiKontribusiPublik([k({ nama_pemberi: "Budi" })]);
		expect(out[0].nama_pemberi).toBe("Budi");
	});
});

describe("kode unik", () => {
	it("hanya metode MUTASI yang pakai kode unik — TUNAI tidak", () => {
		expect(pakaiKodeUnik("TRANSFER_BANK")).toBe(true);
		expect(pakaiKodeUnik("EWALLET")).toBe(true);
		expect(pakaiKodeUnik("QRIS_STATIS")).toBe(true);
		expect(pakaiKodeUnik("TUNAI")).toBe(false);
	});

	it("kode selalu 3 digit, tanpa nol di depan", () => {
		expect(KODE_UNIK_MIN).toBe(100);
		expect(KODE_UNIK_MAKS).toBe(999);
	});

	it("kode yang dipakai klaim MENUNGGU terdaftar; setelah diverifikasi bebas lagi", () => {
		const dipakai = kodeUnikTerpakai([
			k({ status: "MENUNGGU", kode_unik: "123" }),
			k({ id_kontribusi: "k2", status: "DIVERIFIKASI", kode_unik: "456" }),
			k({ id_kontribusi: "k3", status: "MENUNGGU", kode_unik: "" }),
			k({ id_kontribusi: "k4", status: "MENUNGGU", kode_unik: "abc" }),
		]);
		expect(dipakai.has(123)).toBe(true);
		// Sudah diverifikasi: kodenya bebas dipakai klaim berikutnya.
		expect(dipakai.has(456)).toBe(false);
		expect(dipakai.size).toBe(1);
	});

	it("nominal + kode unik tetap yang DIHITUNG sebagai donasi, bukan nominal_transfer", () => {
		// Kode unik cuma penanda. Kalau yang dihitung nominal_transfer, laporan
		// keuangan meleset sebesar kode di setiap baris.
		const hasil = hitungTerkumpul([
			k({ nominal: "50000", kode_unik: "23", nominal_transfer: "50023" }),
		]);
		expect(hasil.terkumpul).toBe(50000);
	});

	it("kode unik ikut terkirim ke jalur warga (itu yang harus ditransfer)", () => {
		const out = proyeksiKontribusiPublik([
			k({ kode_unik: "23", nominal_transfer: "50023" }),
		]);
		expect(out[0].kode_unik).toBe("23");
		expect(out[0].nominal_transfer).toBe("50023");
	});
});

describe("validasi input", () => {
	/** Payload sah minimum; tiap kasus hanya menimpa field yang diujinya. */
	const dasar = {
		judul: "X",
		target: 100,
		bank_tujuan: "BCA",
		nomor_tujuan: "123",
	};

	it("target harus bilangan bulat positif", () => {
		expect(donasiCreateSchema.safeParse({ ...dasar, target: 0 }).success).toBe(
			false,
		);
		expect(donasiCreateSchema.safeParse({ ...dasar, target: -5 }).success).toBe(
			false,
		);
		expect(
			donasiCreateSchema.safeParse({ ...dasar, target: 1.5 }).success,
		).toBe(false);
		expect(donasiCreateSchema.safeParse(dasar).success).toBe(true);
	});

	// Wajib sejak 2026-09-24 (dipisah jadi dua field sejak 2026-09-25): tanpa
	// tujuan, layar konfirmasi warga menampilkan nominal yang harus ditransfer
	// tanpa menyebut transfer ke mana. DUA-DUANYA wajib — bank tanpa nomor
	// (atau sebaliknya) sama-sama membuat donasi tak bisa diselesaikan.
	it("bank dan nomor tujuan wajib diisi", () => {
		expect(
			donasiCreateSchema.safeParse({ judul: "X", target: 100 }).success,
		).toBe(false);
		expect(
			donasiCreateSchema.safeParse({ ...dasar, bank_tujuan: "" }).success,
		).toBe(false);
		expect(
			donasiCreateSchema.safeParse({ ...dasar, bank_tujuan: "   " }).success,
		).toBe(false);
		expect(
			donasiCreateSchema.safeParse({ ...dasar, nomor_tujuan: "" }).success,
		).toBe(false);
		expect(
			donasiCreateSchema.safeParse({ ...dasar, nomor_tujuan: "   " }).success,
		).toBe(false);
		expect(donasiCreateSchema.safeParse(dasar).success).toBe(true);
	});

	it("judul kosong / hanya spasi ditolak", () => {
		expect(
			donasiCreateSchema.safeParse({ judul: "   ", target: 100 }).success,
		).toBe(false);
	});

	it("tanggal harus format YYYY-MM-DD", () => {
		expect(
			kontribusiCreateSchema.safeParse({
				tanggal: "17-08-2026",
				nominal: 1000,
				metode_pembayaran: "TRANSFER_BANK",
			}).success,
		).toBe(false);
		expect(
			kontribusiCreateSchema.safeParse({
				tanggal: "2026-08-17",
				nominal: 1000,
				metode_pembayaran: "TRANSFER_BANK",
			}).success,
		).toBe(true);
	});

	it("metode pembayaran WAJIB dan hanya nilai enum yang sah", () => {
		const dasar = { tanggal: "2026-08-17", nominal: 1000 };
		expect(kontribusiCreateSchema.safeParse(dasar).success).toBe(false);
		expect(
			kontribusiCreateSchema.safeParse({ ...dasar, metode_pembayaran: "QRIS" })
				.success,
		).toBe(false);
		for (const m of METODE_PEMBAYARAN) {
			expect(
				kontribusiCreateSchema.safeParse({ ...dasar, metode_pembayaran: m })
					.success,
			).toBe(true);
		}
	});

	it("penolakan WAJIB punya alasan", () => {
		expect(kontribusiAksiSchema.safeParse({ aksi: "tolak" }).success).toBe(
			false,
		);
		expect(
			kontribusiAksiSchema.safeParse({ aksi: "tolak", catatan_pengurus: "  " })
				.success,
		).toBe(false);
		expect(
			kontribusiAksiSchema.safeParse({
				aksi: "tolak",
				catatan_pengurus: "Rekening tidak cocok",
			}).success,
		).toBe(true);
	});

	it("PATCH tanpa perubahan ditolak", () => {
		expect(donasiUpdateSchema.safeParse({}).success).toBe(false);
		expect(donasiUpdateSchema.safeParse({ diperbarui_pada: "x" }).success).toBe(
			false,
		);
		expect(donasiUpdateSchema.safeParse({ target: 200 }).success).toBe(true);
	});
});
