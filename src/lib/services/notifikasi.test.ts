import { describe, expect, it } from "vitest";
import { STATUS_SURAT } from "@/lib/schemas/surat";
import {
	type BahanNotifikasi,
	susunNotifikasi,
	UMUR_KABAR_HARI,
} from "@/lib/services/notifikasi";

const KOSONG: BahanNotifikasi = {
	suratMenunggu: 0,
	aduanBaru: 0,
	pendaftarPending: 0,
	suratSaya: [],
	donasiSaya: [],
};

const NOW = new Date("2026-08-30T10:00:00Z");

function surat(over: Partial<BahanNotifikasi["suratSaya"][0]> = {}) {
	return {
		nomor_tiket: "SRT-AAA111",
		jenis_surat: "Surat Keterangan Domisili",
		status_surat: STATUS_SURAT.MENUNGGU,
		nomor_surat: "",
		catatan_pengurus: "",
		dibuat_pada: "2026-08-29T10:00:00Z",
		...over,
	};
}

function donasi(over: Partial<BahanNotifikasi["donasiSaya"][0]> = {}) {
	return {
		id_kontribusi: "k1",
		tanggal: "2026-08-29",
		nominal: "50023",
		status: "DIVERIFIKASI",
		catatan_pengurus: "",
		diverifikasi_pada: "2026-08-29T10:00:00Z",
		...over,
	};
}

describe("susunNotifikasi", () => {
	it("tidak ada apa-apa → daftar kosong", () => {
		expect(susunNotifikasi(KOSONG, NOW)).toEqual([]);
	});

	it("surat sendiri yang masih MENUNGGU bukan notifikasi", () => {
		// Warga sudah tahu dia baru mengajukan; yang layak dikabari cuma keputusan.
		const out = susunNotifikasi({ ...KOSONG, suratSaya: [surat()] }, NOW);
		expect(out).toEqual([]);
	});

	it("antrean pengurus tampil sebelum kabar pribadi", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratMenunggu: 2,
				aduanBaru: 1,
				pendaftarPending: 3,
				suratSaya: [
					surat({
						status_surat: STATUS_SURAT.DISETUJUI,
						nomor_surat: "007/RT",
					}),
				],
			},
			NOW,
		);
		expect(out.map((n) => n.id)).toEqual([
			"surat-menunggu",
			"aduan-baru",
			"pendaftar-pending",
			"surat-siap-SRT-AAA111",
		]);
	});

	it("surat disetujui menyebut nomornya", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratSaya: [
					surat({
						status_surat: STATUS_SURAT.DISETUJUI,
						nomor_surat: "007/RT03-RW05/VIII/2026",
					}),
				],
			},
			NOW,
		);
		expect(out[0].detail).toContain("007/RT03-RW05/VIII/2026");
		expect(out[0].nada).toBe("baik");
		expect(out[0].href).toBe("/surat/saya");
	});

	it("surat ditolak membawa catatan pengurus", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratSaya: [
					surat({
						status_surat: STATUS_SURAT.DITOLAK,
						catatan_pengurus: "Keperluan kurang jelas",
					}),
				],
			},
			NOW,
		);
		expect(out[0].detail).toBe("Keperluan kurang jelas");
		expect(out[0].nada).toBe("tolak");
	});

	it("ditolak tanpa catatan tetap punya detail", () => {
		const out = susunNotifikasi(
			{ ...KOSONG, suratSaya: [surat({ status_surat: STATUS_SURAT.DITOLAK })] },
			NOW,
		);
		expect(out[0].detail.length).toBeGreaterThan(0);
	});

	it("kabar lebih tua dari UMUR_KABAR_HARI tidak menempel", () => {
		const tua = new Date(
			NOW.getTime() - (UMUR_KABAR_HARI + 1) * 86_400_000,
		).toISOString();
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratSaya: [
					surat({ status_surat: STATUS_SURAT.DISETUJUI, dibuat_pada: tua }),
				],
			},
			NOW,
		);
		expect(out).toEqual([]);
	});

	it("tanggal tak terbaca tetap ditampilkan, bukan ditelan", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratSaya: [
					surat({ status_surat: STATUS_SURAT.DISETUJUI, dibuat_pada: "" }),
				],
			},
			NOW,
		);
		expect(out).toHaveLength(1);
	});

	it("kabar surat dibatasi 3 walau surat banyak", () => {
		const banyak = Array.from({ length: 6 }, (_, i) =>
			surat({
				nomor_tiket: `SRT-${i}`,
				status_surat: STATUS_SURAT.DISETUJUI,
			}),
		);
		const out = susunNotifikasi({ ...KOSONG, suratSaya: banyak }, NOW);
		expect(out).toHaveLength(3);
	});

	it("id unik supaya aman jadi key React", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratMenunggu: 1,
				aduanBaru: 1,
				pendaftarPending: 1,
				suratSaya: [
					surat({ nomor_tiket: "SRT-A", status_surat: STATUS_SURAT.DISETUJUI }),
					surat({ nomor_tiket: "SRT-B", status_surat: STATUS_SURAT.DITOLAK }),
				],
			},
			NOW,
		);
		const id = out.map((n) => n.id);
		expect(new Set(id).size).toBe(id.length);
	});

	it("setiap notifikasi punya judul, detail, dan tujuan", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				suratMenunggu: 1,
				aduanBaru: 2,
				pendaftarPending: 3,
				suratSaya: [
					surat({ status_surat: STATUS_SURAT.DISETUJUI }),
					surat({ nomor_tiket: "SRT-B", status_surat: STATUS_SURAT.DITOLAK }),
				],
			},
			NOW,
		);
		for (const n of out) {
			expect(n.judul.length, n.id).toBeGreaterThan(0);
			expect(n.detail.length, n.id).toBeGreaterThan(0);
			expect(n.href.startsWith("/"), n.id).toBe(true);
		}
	});
});

describe("susunNotifikasi — donasi sendiri", () => {
	it("donasi DIVERIFIKASI dikabarkan sebagai diterima", () => {
		const out = susunNotifikasi({ ...KOSONG, donasiSaya: [donasi()] }, NOW);
		expect(out).toHaveLength(1);
		expect(out[0].id).toBe("donasi-terima-k1");
		expect(out[0].nada).toBe("baik");
		expect(out[0].href).toBe("/donasi-saya");
	});

	it("donasi DITOLAK membawa alasan pengurus apa adanya", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				donasiSaya: [
					donasi({
						status: "DITOLAK",
						catatan_pengurus: "tidak ada di mutasi",
					}),
				],
			},
			NOW,
		);
		expect(out[0].id).toBe("donasi-tolak-k1");
		expect(out[0].nada).toBe("tolak");
		expect(out[0].detail).toContain("tidak ada di mutasi");
	});

	it("penolakan tanpa catatan tetap memberi kalimat, bukan detail kosong", () => {
		const out = susunNotifikasi(
			{ ...KOSONG, donasiSaya: [donasi({ status: "DITOLAK" })] },
			NOW,
		);
		expect(out[0].detail.length).toBeGreaterThan(0);
	});

	it("donasi MENUNGGU tidak dikabarkan — warga sendiri yang mengirimnya", () => {
		const out = susunNotifikasi(
			{ ...KOSONG, donasiSaya: [donasi({ status: "MENUNGGU" })] },
			NOW,
		);
		expect(out).toEqual([]);
	});

	it("nominal tampil sebagai rupiah, bukan angka mentah", () => {
		const out = susunNotifikasi(
			{ ...KOSONG, donasiSaya: [donasi({ nominal: "50023" })] },
			NOW,
		);
		expect(out[0].judul).toContain("50.023");
	});

	it("kabar donasi dibatasi 3 dan id-nya unik", () => {
		const banyak = Array.from({ length: 5 }, (_, i) =>
			donasi({ id_kontribusi: `k${i}` }),
		);
		const out = susunNotifikasi({ ...KOSONG, donasiSaya: banyak }, NOW);
		expect(out).toHaveLength(3);
		const id = out.map((n) => n.id);
		expect(new Set(id).size).toBe(id.length);
	});

	// Riwayat warga terbaru dulu, jadi tiga donasi MENUNGGU yang baru dicatat
	// berdiri di DEPAN. Kalau daftarnya dipotong sebelum disaring, kabar
	// "sudah diterima" di baris keempat tak pernah muncul — warga tak tahu
	// uangnya sudah dicek.
	it("MENUNGGU di depan tidak memakan jatah kabar keputusan", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				donasiSaya: [
					donasi({ id_kontribusi: "m1", status: "MENUNGGU" }),
					donasi({ id_kontribusi: "m2", status: "MENUNGGU" }),
					donasi({ id_kontribusi: "m3", status: "MENUNGGU" }),
					donasi({ id_kontribusi: "m4", status: "MENUNGGU" }),
					donasi({ id_kontribusi: "k9" }),
				],
			},
			NOW,
		);
		expect(out.map((n) => n.id)).toEqual(["donasi-terima-k9"]);
	});

	// Yang diukur adalah waktu KEPUTUSAN, bukan tanggal transfer: baris di sini
	// sudah diputus lebih dari UMUR_KABAR_HARI lalu.
	it("donasi keputusan yang sudah lama tidak lagi dikabarkan", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				donasiSaya: [
					donasi({
						tanggal: "2026-01-01",
						diverifikasi_pada: "2026-01-02T10:00:00Z",
					}),
				],
			},
			NOW,
		);
		expect(out).toEqual([]);
	});

	// Kalau jendelanya dikur dari `tanggal` (yang warga ketik di formulir), RT
	// yang mencocokkan mutasi terlambat memutuskan hari ini atas transfer lama
	// dan warga tidak pernah diberi tahu. Jalur penuhnya diuji lewat penulis
	// asli di donasi-saya.test.ts; di sini kontrak kolomnya yang dipatok.
	it("keputusan BARU atas transfer lama tetap dikabarkan", () => {
		const out = susunNotifikasi(
			{
				...KOSONG,
				donasiSaya: [
					donasi({
						tanggal: "2026-01-01",
						diverifikasi_pada: "2026-08-30T09:00:00Z",
					}),
				],
			},
			NOW,
		);
		expect(out.map((n) => n.id)).toEqual(["donasi-terima-k1"]);
	});
});
