import { describe, expect, it } from "vitest";
import {
	bersihkanNamaBerkas,
	DOKUMEN_HEADERS,
	EKSTENSI_TIPE,
	MAKS_DOKUMEN_PER_RT,
	MAKS_UKURAN_BERKAS,
	TIPE_DIIZINKAN,
	tipeDariMagicBytes,
} from "@/lib/schemas/dokumen";

/**
 * Aturan keamanan unggah berkas (PRD §7). Ini yang berdiri antara RT dan
 * berkas jahat, jadi diuji dari sisi yang MENOLAK, bukan yang menerima.
 */

/** Bangun kepala berkas dari byte mentah. */
const bytes = (...b: number[]) => new Uint8Array(b);

describe("tipeDariMagicBytes — tipe ditentukan dari ISI, bukan nama", () => {
	it("mengenali PDF asli", () => {
		expect(tipeDariMagicBytes(bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31))).toBe(
			"application/pdf",
		);
	});

	it("mengenali JPEG", () => {
		expect(tipeDariMagicBytes(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(
			"image/jpeg",
		);
	});

	it("mengenali PNG", () => {
		expect(
			tipeDariMagicBytes(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
		).toBe("image/png");
	});

	it("MENOLAK .exe bernama .pdf (§7 aturan 8: ekstensi ganda)", () => {
		// "MZ" = kepala executable Windows. Nama berkasnya bisa apa saja.
		expect(tipeDariMagicBytes(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull();
	});

	it("MENOLAK ZIP (Office .docx/.xlsx adalah zip — sengaja tidak diizinkan)", () => {
		expect(tipeDariMagicBytes(bytes(0x50, 0x4b, 0x03, 0x04))).toBeNull();
	});

	it("MENOLAK skrip teks polos", () => {
		expect(
			tipeDariMagicBytes(new TextEncoder().encode("#!/bin/sh\nrm -rf /")),
		).toBeNull();
	});

	it("MENOLAK kepala kosong tanpa melempar", () => {
		expect(tipeDariMagicBytes(bytes())).toBeNull();
		expect(tipeDariMagicBytes(bytes(0x25))).toBeNull();
	});
});

describe("bersihkanNamaBerkas — §7 aturan 3", () => {
	it("membuang path traversal Unix", () => {
		expect(bersihkanNamaBerkas("../../etc/passwd")).toBe("passwd");
	});

	it("membuang path traversal Windows", () => {
		expect(bersihkanNamaBerkas("..\\..\\Windows\\system32\\evil.pdf")).toBe(
			"evil.pdf",
		);
	});

	it("membuang karakter kendali dan kutip yang merusak header", () => {
		const hasil = bersihkanNamaBerkas('surat"\r\nX-Evil: 1.pdf');
		expect(hasil).not.toMatch(/["\r\n]/);
		expect(hasil).toContain("surat");
	});

	it("memotong nama yang kepanjangan", () => {
		expect(bersihkanNamaBerkas("a".repeat(500)).length).toBeLessThanOrEqual(
			200,
		);
	});

	it("memberi nama cadangan kalau hasilnya kosong", () => {
		expect(bersihkanNamaBerkas("")).toBe("dokumen");
		expect(bersihkanNamaBerkas("   ")).toBe("dokumen");
		expect(bersihkanNamaBerkas("///")).toBe("dokumen");
	});
});

describe("batas dan allowlist", () => {
	// 2 MB, keputusan Udi 2026-09-23. Batas atas yang mengikat bukan selera:
	// Vercel menolak badan permintaan Function di atas 4,5 MB dengan 413-nya
	// sendiri, sebelum route kita sempat menjawab. Jadi angka ini harus tetap
	// di bawah 4,5 MB apa pun yang terjadi.
	it("batas ukuran 2 MB dan tetap di bawah batas badan Vercel", () => {
		expect(MAKS_UKURAN_BERKAS).toBe(2 * 1024 * 1024);
		expect(MAKS_UKURAN_BERKAS).toBeLessThan(4.5 * 1024 * 1024);
	});

	it("batas 200 dokumen per RT (§7 aturan 9)", () => {
		expect(MAKS_DOKUMEN_PER_RT).toBe(200);
	});

	it("hanya PDF/JPG/PNG — Office sengaja tidak ada (§9 keputusan 4)", () => {
		expect([...TIPE_DIIZINKAN]).toEqual([
			"application/pdf",
			"image/jpeg",
			"image/png",
		]);
		expect(TIPE_DIIZINKAN as readonly string[]).not.toContain(
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		);
	});

	it("setiap tipe punya ekstensi unduhan", () => {
		for (const t of TIPE_DIIZINKAN) {
			expect(EKSTENSI_TIPE[t]).toBeTruthy();
		}
	});
});

describe("DOKUMEN_HEADERS — urutan kolom harus cocok dengan kunci_objek", () => {
	it("memuat kolom yang dibutuhkan skema PRD §4", () => {
		for (const kolom of [
			"id_dokumen",
			"judul",
			"kategori",
			"nama_file",
			"tipe_file",
			"ukuran_bytes",
			"kunci_objek",
			"visibilitas",
			"id_rt",
			"is_aktif",
		]) {
			expect(DOKUMEN_HEADERS as readonly string[]).toContain(kolom);
		}
	});

	it("menyimpan kunci_objek, BUKAN url penuh (§4: URL penyimpanan bisa kedaluwarsa)", () => {
		expect(DOKUMEN_HEADERS as readonly string[]).toContain("kunci_objek");
		expect(DOKUMEN_HEADERS as readonly string[]).not.toContain("url");
		expect(DOKUMEN_HEADERS as readonly string[]).not.toContain("blob_url");
	});

	it("tidak ada kolom dobel", () => {
		expect(new Set(DOKUMEN_HEADERS).size).toBe(DOKUMEN_HEADERS.length);
	});
});
