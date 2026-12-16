import { describe, expect, it } from "vitest";
import {
	canTransitionSurat,
	JENIS_SURAT,
	STATUS_SURAT,
	suratCreateSchema,
	suratDecisionSchema,
} from "@/lib/schemas/surat";
import {
	bulanRomawi,
	formatNomorSurat,
	MASA_BERLAKU_HARI,
	newKodeVerifikasi,
	newTiketSurat,
	samarkanNama,
	sudahKedaluwarsa,
	tanggalBerlaku,
} from "@/lib/services/surat-nomor";

// Identitas TIDAK ada di skema lagi: server mengambilnya dari akun yang
// disetujui Ketua RT. Permohonan cuma membawa jenis, keperluan, HP, pernyataan.
const valid = {
	jenis_surat: JENIS_SURAT.DOMISILI,
	keperluan: "Syarat pembukaan rekening bank",
	no_hp: "081234567890",
	pernyataan_benar: true as const,
};

describe("suratCreateSchema", () => {
	it("menerima permohonan lengkap", () => {
		expect(suratCreateSchema.safeParse(valid).success).toBe(true);
	});

	it("menolak jenis surat di luar daftar", () => {
		const r = suratCreateSchema.safeParse({
			...valid,
			jenis_surat: "Surat Sakti",
		});
		expect(r.success).toBe(false);
	});

	it("mengabaikan No. KK / NIK yang dikirim klien", () => {
		// Kalau suatu saat kolom identitas kembali masuk ke skema, tes ini gagal —
		// itu memang tujuannya: identitas hanya boleh datang dari akun.
		const r = suratCreateSchema.safeParse({
			...valid,
			no_kk: "3204010101010001",
			nik: "3204010101010002",
		});
		expect(r.success).toBe(true);
		expect(r.success && "no_kk" in r.data).toBe(false);
		expect(r.success && "nik" in r.data).toBe(false);
	});

	it("menolak keperluan terlalu pendek", () => {
		expect(
			suratCreateSchema.safeParse({ ...valid, keperluan: "x" }).success,
		).toBe(false);
	});

	it("wajib mencentang pernyataan kebenaran data", () => {
		const r = suratCreateSchema.safeParse({
			...valid,
			pernyataan_benar: false,
		});
		expect(r.success).toBe(false);
	});

	it("menolak jenis surat di luar daftar", () => {
		expect(
			suratCreateSchema.safeParse({ ...valid, jenis_surat: "Surat Sakti" })
				.success,
		).toBe(false);
	});
});

describe("suratDecisionSchema", () => {
	it("DISETUJUI tidak wajib catatan", () => {
		expect(
			suratDecisionSchema.safeParse({ status_surat: STATUS_SURAT.DISETUJUI })
				.success,
		).toBe(true);
	});

	it("DITOLAK wajib alasan", () => {
		expect(
			suratDecisionSchema.safeParse({ status_surat: STATUS_SURAT.DITOLAK })
				.success,
		).toBe(false);
		expect(
			suratDecisionSchema.safeParse({
				status_surat: STATUS_SURAT.DITOLAK,
				catatan_pengurus: "Data alamat tidak sesuai.",
			}).success,
		).toBe(true);
	});

	it("DIBATALKAN wajib alasan", () => {
		expect(
			suratDecisionSchema.safeParse({ status_surat: STATUS_SURAT.DIBATALKAN })
				.success,
		).toBe(false);
	});
});

describe("canTransitionSurat", () => {
	it("MENUNGGU bisa ke DISETUJUI atau DITOLAK", () => {
		expect(canTransitionSurat("MENUNGGU", STATUS_SURAT.DISETUJUI)).toBe(true);
		expect(canTransitionSurat("MENUNGGU", STATUS_SURAT.DITOLAK)).toBe(true);
	});

	it("DISETUJUI hanya bisa DIBATALKAN", () => {
		expect(canTransitionSurat("DISETUJUI", STATUS_SURAT.DIBATALKAN)).toBe(true);
		expect(canTransitionSurat("DISETUJUI", STATUS_SURAT.DITOLAK)).toBe(false);
	});

	it("DITOLAK dan DIBATALKAN terminal", () => {
		expect(canTransitionSurat("DITOLAK", STATUS_SURAT.DISETUJUI)).toBe(false);
		expect(canTransitionSurat("DIBATALKAN", STATUS_SURAT.DISETUJUI)).toBe(
			false,
		);
	});
});

describe("formatNomorSurat", () => {
	it("memakai bulan romawi dan padding 3 digit", () => {
		const d = new Date("2026-08-30T00:00:00Z");
		expect(formatNomorSurat(12, "03", "05", d)).toBe("012/RT03-RW05/VIII/2026");
	});

	it("mem-pad rt/rw satu digit", () => {
		const d = new Date("2026-01-05T00:00:00Z");
		expect(formatNomorSurat(1, "3", "5", d)).toBe("001/RT03-RW05/I/2026");
	});

	it("tidak memotong nomor di atas 999", () => {
		const d = new Date("2026-12-01T00:00:00Z");
		expect(formatNomorSurat(1024, "03", "05", d)).toBe(
			"1024/RT03-RW05/XII/2026",
		);
	});

	it("bulanRomawi benar untuk semua bulan", () => {
		const romawi = [
			"I",
			"II",
			"III",
			"IV",
			"V",
			"VI",
			"VII",
			"VIII",
			"IX",
			"X",
			"XI",
			"XII",
		];
		for (let m = 0; m < 12; m++) {
			expect(bulanRomawi(new Date(2026, m, 15))).toBe(romawi[m]);
		}
	});
});

describe("kode verifikasi & tiket", () => {
	it("kode verifikasi 8 karakter tanpa 0/O/1/I/L", () => {
		for (let i = 0; i < 50; i++) {
			const k = newKodeVerifikasi();
			expect(k).toHaveLength(8);
			expect(k).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
		}
	});

	it("tiket berpola SRT-XXXXXX", () => {
		expect(newTiketSurat()).toMatch(
			/^SRT-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/,
		);
	});

	it("kode tidak berulang dalam 200 percobaan", () => {
		const set = new Set(Array.from({ length: 200 }, () => newKodeVerifikasi()));
		expect(set.size).toBe(200);
	});
});

describe("samarkanNama", () => {
	it("menyisakan nama depan saja", () => {
		expect(samarkanNama("BUDI SANTOSO")).toBe("BUDI S***");
	});

	it("menyamarkan semua kata setelah nama depan", () => {
		expect(samarkanNama("Asep Rudi Luqmanul Hakim")).toBe(
			"Asep R*** L*** H***",
		);
	});

	it("nama tunggal panjang dipotong", () => {
		expect(samarkanNama("Suparman")).toBe("Sup***");
	});

	it("nama tunggal pendek dibiarkan", () => {
		expect(samarkanNama("Ali")).toBe("Ali");
	});

	it("nama kosong tidak melempar", () => {
		expect(samarkanNama("   ")).toBe("—");
	});
});

describe("masa berlaku", () => {
	it("berlaku 30 hari sejak terbit", () => {
		expect(MASA_BERLAKU_HARI).toBe(30);
		const terbit = new Date("2026-08-30T00:00:00Z");
		expect(tanggalBerlaku(terbit).toISOString().slice(0, 10)).toBe(
			"2026-09-29",
		);
	});

	it("belum kedaluwarsa di hari ke-29", () => {
		const terbit = new Date("2026-08-01T00:00:00Z");
		expect(
			sudahKedaluwarsa(terbit.toISOString(), new Date("2026-08-30T00:00:00Z")),
		).toBe(false);
	});

	it("kedaluwarsa setelah 30 hari", () => {
		const terbit = new Date("2026-08-01T00:00:00Z");
		expect(
			sudahKedaluwarsa(terbit.toISOString(), new Date("2026-09-05T00:00:00Z")),
		).toBe(true);
	});

	it("tanggal kosong dianggap belum kedaluwarsa", () => {
		expect(sudahKedaluwarsa("")).toBe(false);
	});
});
