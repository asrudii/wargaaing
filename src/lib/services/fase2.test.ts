import { describe, expect, it } from "vitest";
import { susunRingkasan } from "@/lib/services/dashboard";
import { perluDitindak, STATUS } from "@/lib/services/status";
import {
	labelWilayah,
	type WilayahBawaan,
	wilayahUntuk,
} from "@/lib/tenant/wilayah";

const NOW = new Date("2026-09-12");

/** Baris KK minimal dengan status tertentu. */
const kk = (status: string) => ({
	id_keluarga: "k1",
	status_verifikasi: status,
	diperbarui_pada: "2026-09-01T00:00:00.000Z",
});

/** Baris warga minimal. */
const wg = (status: string, jk = "Laki-laki", lahir = "1990-01-01") => ({
	id_warga: "w1",
	status_verifikasi: status,
	jenis_kelamin: jk,
	tanggal_lahir: lahir,
});

/**
 * Regression laporan 12 Sep: "Angka total di dashboard masih memasukkan angka
 * KK yang belum terverifikasi."
 */
describe("susunRingkasan hanya menghitung data terverifikasi", () => {
	it("KK menunggu/perbaikan tidak masuk Total Kartu Keluarga", () => {
		const out = susunRingkasan(
			[kk(STATUS.TERVERIFIKASI), kk(STATUS.MENUNGGU), kk(STATUS.PERBAIKAN)],
			[],
			NOW,
		);
		expect(out.totalKk).toBe(1);
		expect(out.menungguVerifikasi).toBe(1);
	});

	it("warga belum terverifikasi tidak masuk Total Warga/demografi", () => {
		const out = susunRingkasan(
			[],
			[wg(STATUS.TERVERIFIKASI), wg(STATUS.MENUNGGU, "Perempuan")],
			NOW,
		);
		expect(out.totalWarga).toBe(1);
		expect(out.lakiLaki).toBe(1);
		expect(out.perempuan).toBe(0);
	});

	it("Belum Diperbarui hanya dari KK terverifikasi", () => {
		const tua = {
			...kk(STATUS.TERVERIFIKASI),
			diperbarui_pada: "2020-01-01T00:00:00.000Z",
		};
		const baru = {
			...kk(STATUS.MENUNGGU),
			diperbarui_pada: "2020-01-01T00:00:00.000Z",
		};
		expect(susunRingkasan([tua, baru], [], NOW).belumDiperbarui).toBe(1);
	});
});

/**
 * Regression laporan 12 Sep: KK berstatus "PERLU PERBAIKAN" tidak muncul di
 * tab mana pun — "Semua KK" hanya TERVERIFIKASI, "Perlu Verifikasi" hanya
 * MENUNGGU.
 */
describe("perluDitindak", () => {
	it("mencakup MENUNGGU dan PERLU PERBAIKAN", () => {
		expect(perluDitindak(STATUS.MENUNGGU)).toBe(true);
		expect(perluDitindak(STATUS.PERBAIKAN)).toBe(true);
	});

	it("tidak mencakup yang sudah terverifikasi atau masih draft", () => {
		expect(perluDitindak(STATUS.TERVERIFIKASI)).toBe(false);
		expect(perluDitindak(STATUS.DRAFT)).toBe(false);
	});
});

/**
 * Regression laporan 12 Sep: kartu user menampilkan "RT 02/RW 03" untuk akun
 * RT 01 — nilainya datang dari env build-time NEXT_PUBLIC_RT/RW.
 */
describe("wilayahUntuk", () => {
	const bawaan: WilayahBawaan = {
		rt: "02",
		rw: "03",
		kelurahan_desa: "Cikalong",
		kecamatan: "Cikalong Wetan",
		kabupaten_kota: "Bandung Barat",
		provinsi: "Jawa Barat",
	};

	it("memakai RT pengguna, bukan nilai bawaan env", () => {
		const w = wilayahUntuk(
			"01",
			{ namaRt: "RT 01", rw: "03", kelurahan: "Cikalong" },
			bawaan,
		);
		expect(labelWilayah(w)).toBe("RT 01 / RW 03");
		expect(w.nama).toBe("RT 01");
	});

	it("id_rt kosong BUKAN aggregate = mode satu RT, pakai bawaan env", () => {
		const w = wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan);
		expect(w.rt).toBe("02");
		expect(w.nama).toBe("Semua RT");
	});

	it("superadmin Semua RT tidak memakai RT env (label 12 Sep)", () => {
		const w = wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan, {
			aggregate: true,
		});
		expect(w.rt).toBe("");
		expect(labelWilayah(w)).toBe("Semua RT");
	});

	it("nama RT cadangan bila registry tidak mengisi nama_rt", () => {
		expect(wilayahUntuk("07", { namaRt: "" }, bawaan).nama).toBe("RT 07");
	});

	it("rw/kelurahan dari registry menang atas env", () => {
		const w = wilayahUntuk("05", { rw: "09", kelurahan: "Mekarsari" }, bawaan);
		expect(w.rw).toBe("09");
		expect(w.kelurahan).toBe("Mekarsari");
	});
});
