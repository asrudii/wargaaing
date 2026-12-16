import { describe, expect, it } from "vitest";
import { anggotaSchema, wargaUpdateSchema } from "@/lib/schemas/keluarga";
import {
	batasTanggalLahir,
	bulanSekarang,
	formatTanggalId,
	geserBulan,
	hariIni,
	keIso,
	keTanggal,
	labelBulan,
	rentangBulan,
	validasiTanggalLahir,
} from "@/lib/services/tanggal";

/**
 * Regression laporan 12 Sep: "tanggal lahir belum ada validasi, masih bisa
 * pilih masa depan."
 */
describe("validasiTanggalLahir", () => {
	const now = new Date(2026, 8, 12); // 12 Sep 2026 lokal

	it("menerima tanggal di masa lalu dan hari ini", () => {
		expect(validasiTanggalLahir("1985-08-17", now).ok).toBe(true);
		expect(validasiTanggalLahir("2026-09-12", now).ok).toBe(true);
	});

	it("menolak tanggal di masa depan", () => {
		const r = validasiTanggalLahir("2026-09-13", now);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.pesan).toContain("masa depan");
	});

	it("menolak sebelum 1900 dan tanggal tidak valid", () => {
		expect(validasiTanggalLahir("1899-12-31", now).ok).toBe(false);
		expect(validasiTanggalLahir("2026-02-31", now).ok).toBe(false);
		expect(validasiTanggalLahir("bukan-tanggal", now).ok).toBe(false);
	});
});

describe("tanggal lokal", () => {
	it("keIso memakai waktu lokal, bukan UTC", () => {
		// 1 Jan 2026 00:30 lokal — UTC bisa jatuh 31 Des 2025.
		expect(keIso(new Date(2026, 0, 1, 0, 30))).toBe("2026-01-01");
	});

	it("keTanggal menolak tanggal meluber", () => {
		expect(keTanggal("2026-02-31")).toBe(null);
	});

	it("formatTanggalId memakai nama bulan Indonesia", () => {
		expect(formatTanggalId("2026-09-12")).toContain("September");
	});

	it("batas atas adalah hari ini", () => {
		const now = new Date(2026, 8, 12);
		expect(keIso(batasTanggalLahir(now).batasAtas)).toBe(hariIni(now));
	});
});

/** Skema yang dipakai form dashboard + form publik. */
describe("skema tanggal lahir", () => {
	const base = {
		nik: "3273010101010001",
		nama_lengkap: "Budi",
		jenis_kelamin: "Laki-laki" as const,
		tempat_lahir: "Bandung",
		agama: "Islam",
		pendidikan_terakhir: "SLTA/Sederajat",
		jenis_pekerjaan: "Karyawan",
		status_perkawinan: "Belum Kawin",
		status_hubungan_dalam_keluarga: "Anak",
		nama_ayah: "Ayah",
		nama_ibu: "Ibu",
	};

	it("anggotaSchema menerima tanggal lahir wajar", () => {
		const r = anggotaSchema.safeParse({ ...base, tanggal_lahir: "1990-05-01" });
		expect(r.success ? "ok" : JSON.stringify(r.error.issues)).toBe("ok");
	});

	it("anggotaSchema menolak tanggal lahir masa depan", () => {
		const r = anggotaSchema.safeParse({ ...base, tanggal_lahir: "2999-01-01" });
		expect(r.success).toBe(false);
	});

	it("wargaUpdateSchema menolak tanggal lahir masa depan", () => {
		const r = wargaUpdateSchema.safeParse({ tanggal_lahir: "2999-01-01" });
		expect(r.success).toBe(false);
	});
});

/**
 * Regression 2026-10-17: penggeser bulan halaman kas salah bulan di WIB.
 *
 * Versi lama membangun tengah malam lokal lalu membacanya lewat `toISOString()`
 * (UTC, −7 jam di WIB) — "berikutnya" tak pernah maju, "sebelumnya" melompat
 * dua bulan. Catatan: di runner ber-TZ UTC nilai lamanya KEBETULAN benar, jadi
 * test ini menjaga kontraknya, bukan membuktikan bug lamanya; buktinya ada di
 * komentar fungsi + pengukuran di Asia/Jakarta.
 */
describe("bulan (waktu lokal)", () => {
	it("bulanSekarang memakai komponen LOKAL dari `now`", () => {
		// 1 Jan 2027 06:00 WIB — UTC-nya masih 31 Des 2026 23:00.
		const now = new Date(2027, 0, 1, 6, 0, 0);
		expect(bulanSekarang(now)).toBe("2027-01");
	});

	it("geserBulan maju satu dan mundur satu, persis", () => {
		expect(geserBulan("2026-10", 1)).toBe("2026-11");
		expect(geserBulan("2026-10", -1)).toBe("2026-09");
	});

	it("geserBulan menyeberangi batas tahun", () => {
		expect(geserBulan("2026-12", 1)).toBe("2027-01");
		expect(geserBulan("2027-01", -1)).toBe("2026-12");
	});

	it("geserBulan tak meluber di bulan pendek dan delta besar", () => {
		expect(geserBulan("2026-01", 12)).toBe("2027-01");
		expect(geserBulan("2026-03", -12)).toBe("2025-03");
		expect(geserBulan("2026-08", 6)).toBe("2027-02");
	});

	it("geserBulan mengembalikan apa adanya kalau bentuknya salah", () => {
		expect(geserBulan("agustus", 1)).toBe("agustus");
		expect(geserBulan("", 1)).toBe("");
		expect(geserBulan("2026-13", 1)).toBe("2026-13");
	});

	it("labelBulan memakai nama bulan Indonesia", () => {
		expect(labelBulan("2026-10")).toBe("Oktober 2026");
		expect(labelBulan("2026-01")).toBe("Januari 2026");
		expect(labelBulan("bukan")).toBe("bukan");
	});
});

/** Rentang bulan = default saringan /kas sejak 2026-10-17. */
describe("rentangBulan", () => {
	it("satu bulan penuh, hari terakhir dihitung", () => {
		expect(rentangBulan("2026-10")).toEqual({
			dari: "2026-10-01",
			sampai: "2026-10-31",
		});
		expect(rentangBulan("2026-12")).toEqual({
			dari: "2026-12-01",
			sampai: "2026-12-31",
		});
	});

	it("Februari tidak pernah jadi 31", () => {
		expect(rentangBulan("2026-02")?.sampai).toBe("2026-02-28");
		expect(rentangBulan("2024-02")?.sampai).toBe("2024-02-29"); // kabisat
	});

	it("bulan tak sah → null (pemanggil yang memutuskan)", () => {
		expect(rentangBulan("agustus")).toBe(null);
		expect(rentangBulan("2026-13")).toBe(null);
		expect(rentangBulan("")).toBe(null);
	});

	it("bulanSekarang + rentangBulan = bulan berjalan utuh", () => {
		const now = new Date(2027, 0, 1, 6, 0, 0); // 1 Jan 2027 06:00 WIB
		expect(rentangBulan(bulanSekarang(now))).toEqual({
			dari: "2027-01-01",
			sampai: "2027-01-31",
		});
	});
});
