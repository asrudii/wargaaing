import { describe, expect, it } from "vitest";
import {
	canTransitionAduan,
	KATEGORI_ADUAN,
	normalizeHp,
	pengaduanCreateSchema,
	pengaduanUpdateSchema,
	STATUS_ADUAN,
} from "@/lib/schemas/pengaduan";
import { newTicket } from "@/lib/services/pengaduan";

const valid = {
	nama_pelapor: "Budi Dummy",
	no_hp_pelapor: "081234567890",
	kategori: KATEGORI_ADUAN[0],
	urgensi: "Sedang" as const,
	lokasi: "Jl. Melati No. 5",
	isi_aduan:
		"Sampah menumpuk di depan pos ronda sudah tiga hari tidak diangkut.",
	consent_pdp: true as const,
};

describe("normalizeHp", () => {
	it("menyeragamkan +62/62/08 ke 08", () => {
		expect(normalizeHp("+6281234567890")).toBe("081234567890");
		expect(normalizeHp("6281234567890")).toBe("081234567890");
		expect(normalizeHp("081234567890")).toBe("081234567890");
		expect(normalizeHp(" 0812-3456-7890 ")).toBe("081234567890");
	});
});

describe("pengaduanCreateSchema", () => {
	it("menerima aduan yang lengkap", () => {
		expect(pengaduanCreateSchema.safeParse(valid).success).toBe(true);
	});

	it("menolak nomor HP asing", () => {
		const r = pengaduanCreateSchema.safeParse({
			...valid,
			no_hp_pelapor: "12345",
		});
		expect(r.success).toBe(false);
	});

	it("menerima format +62 dan 62", () => {
		for (const hp of ["+6281234567890", "6281234567890"]) {
			expect(
				pengaduanCreateSchema.safeParse({ ...valid, no_hp_pelapor: hp })
					.success,
			).toBe(true);
		}
	});

	it("menolak aduan terlalu pendek — tidak bisa ditindak", () => {
		const r = pengaduanCreateSchema.safeParse({
			...valid,
			isi_aduan: "jalan rusak",
		});
		expect(r.success).toBe(false);
	});

	it("menolak tanpa consent PDP", () => {
		const r = pengaduanCreateSchema.safeParse({ ...valid, consent_pdp: false });
		expect(r.success).toBe(false);
	});
});

describe("pengaduanUpdateSchema", () => {
	it("SELESAI wajib pakai catatan — warga harus tahu apa yang dikerjakan", () => {
		expect(
			pengaduanUpdateSchema.safeParse({
				status_aduan: STATUS_ADUAN.SELESAI,
				catatan_pengurus: "",
			}).success,
		).toBe(false);
		expect(
			pengaduanUpdateSchema.safeParse({
				status_aduan: STATUS_ADUAN.SELESAI,
				catatan_pengurus: "Sudah diangkut petugas 30/08.",
			}).success,
		).toBe(true);
	});

	it("DITOLAK juga wajib beralasan", () => {
		expect(
			pengaduanUpdateSchema.safeParse({
				status_aduan: STATUS_ADUAN.DITOLAK,
				catatan_pengurus: "",
			}).success,
		).toBe(false);
	});

	it("DIPROSES boleh tanpa catatan", () => {
		expect(
			pengaduanUpdateSchema.safeParse({ status_aduan: STATUS_ADUAN.DIPROSES })
				.success,
		).toBe(true);
	});
});

describe("canTransitionAduan", () => {
	it("BARU boleh ke semua status kerja", () => {
		expect(canTransitionAduan(STATUS_ADUAN.BARU, STATUS_ADUAN.DIPROSES)).toBe(
			true,
		);
		expect(canTransitionAduan(STATUS_ADUAN.BARU, STATUS_ADUAN.SELESAI)).toBe(
			true,
		);
	});

	it("SELESAI dan DITOLAK terminal — tidak bisa dibuka ulang", () => {
		expect(
			canTransitionAduan(STATUS_ADUAN.SELESAI, STATUS_ADUAN.DIPROSES),
		).toBe(false);
		expect(
			canTransitionAduan(STATUS_ADUAN.DITOLAK, STATUS_ADUAN.DIPROSES),
		).toBe(false);
	});

	it("status ngawur ditolak, bukan bikin crash", () => {
		expect(canTransitionAduan("ENTAH", STATUS_ADUAN.SELESAI)).toBe(false);
	});
});

describe("newTicket", () => {
	it("format ADU-YYMMDD-XXXX", () => {
		const t = newTicket(new Date("2026-08-30T10:00:00Z"));
		expect(t).toMatch(/^ADU-260830-[2-9A-HJ-NP-Z]{4}$/);
	});

	it("tidak berurutan — tiket tak bisa ditebak untuk membaca aduan orang lain", () => {
		const set = new Set(Array.from({ length: 200 }, () => newTicket()));
		expect(set.size).toBeGreaterThan(190);
	});

	it("tanpa karakter ambigu 0/O/1/I/L", () => {
		const suffixes = Array.from({ length: 100 }, () => newTicket().slice(-4));
		expect(suffixes.join("")).not.toMatch(/[01OIL]/);
	});
});
