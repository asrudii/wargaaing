import { describe, expect, it } from "vitest";
import { kunciDraft } from "@/lib/hooks/use-draft";
import { scopeDraft } from "./scope-draft";

/**
 * Pagar untuk kebocoran draft antar-akun (kelas yang sama dengan bocornya cache
 * antar-akun, tapi dengan akibat yang LEBIH tahan lama).
 *
 * Draft form KK (`erte:draft:keluarga-baru`) memuat PII warga: NIK, nomor KK,
 * nama, alamat. Kuncinya dulu GLOBAL — di perangkat yang dipakai bergantian
 * (HP kantor RT), pengurus berikutnya membuka form dan melihat draft pengurus
 * sebelumnya.
 *
 * ⚠️ Muat ulang dokumen TIDAK menolong di sini: draft ada di localStorage, jadi
 * ia selamat melewati reload. Yang menutupnya hanya pemisahan KUNCI.
 */
describe("scopeDraft — pemisah penyimpanan draft per akun", () => {
	it("tanpa akun (jalur publik) memakai scope 'publik'", () => {
		expect(scopeDraft()).toBe("publik");
		expect(scopeDraft(null)).toBe("publik");
		expect(scopeDraft("")).toBe("publik");
	});

	it("dua akun berbeda menghasilkan scope berbeda", () => {
		expect(scopeDraft("ketua.rt01@uji.local")).not.toBe(
			scopeDraft("ketua.rt02@uji.local"),
		);
	});

	it("akun yang sama → scope sama, walau beda spasi/besar-kecil huruf", () => {
		const a = scopeDraft("Ketua.RT01@Uji.Local");
		expect(scopeDraft("  ketua.rt01@uji.local  ")).toBe(a);
	});

	it("deterministik dan tidak memuat email mentah (PII di kunci storage)", () => {
		const s = scopeDraft("ketua.rt01@uji.local");
		expect(s).toBe(scopeDraft("ketua.rt01@uji.local"));
		expect(s).not.toContain("@");
		expect(s).not.toContain("uji");
		expect(s.length).toBeGreaterThan(0);
		expect(s).toMatch(/^[0-9a-z]+$/);
	});

	it("scope tidak bentrok dengan kata 'publik'", () => {
		expect(scopeDraft("publik@uji.local")).not.toBe("publik");
	});
});

describe("kunciDraft — kunci penyimpanan per scope", () => {
	it("tanpa scope: perilaku lama dipertahankan (kunci apa adanya)", () => {
		expect(kunciDraft("erte:draft:keluarga-baru")).toBe(
			"erte:draft:keluarga-baru",
		);
		expect(kunciDraft("erte:draft:keluarga-baru", "")).toBe(
			"erte:draft:keluarga-baru",
		);
	});

	it("dengan scope: kunci dipisah, dua akun tidak berbagi draft", () => {
		const k1 = kunciDraft(
			"erte:draft:keluarga-baru",
			scopeDraft("a@uji.local"),
		);
		const k2 = kunciDraft(
			"erte:draft:keluarga-baru",
			scopeDraft("b@uji.local"),
		);
		expect(k1).not.toBe(k2);
		expect(k1.startsWith("erte:draft:keluarga-baru@")).toBe(true);
	});

	it("kunci turunan (mis. ':step') ikut terpisah", () => {
		const k1 = `${kunciDraft("d", scopeDraft("a@uji.local"))}:step`;
		const k2 = `${kunciDraft("d", scopeDraft("b@uji.local"))}:step`;
		expect(k1).not.toBe(k2);
	});
});
