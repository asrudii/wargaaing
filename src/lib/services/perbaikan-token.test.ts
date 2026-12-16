import { describe, expect, it } from "vitest";
import {
	bacaTokenPerbaikan,
	buatTokenPerbaikan,
	tautanPerbaikan,
} from "@/lib/services/perbaikan-token";

/**
 * Tautan perbaikan adalah SATU-SATUNYA otorisasi warga tanpa akun: siapa pun
 * yang memegangnya bisa membaca dan menulis data KK. Kalau tanda tangannya bisa
 * dipalsukan atau kedaluwarsanya diabaikan, data warga di RT mana pun terbuka.
 */

const RAHASIA = "rahasia-uji";
process.env.AUTH_SECRET = RAHASIA;

describe("token perbaikan", () => {
	it("menerima token yang dibuat sendiri", () => {
		const t = buatTokenPerbaikan("01", "01HZABCDEF");
		const hasil = bacaTokenPerbaikan(t);
		expect(hasil).toEqual({ ok: true, idRt: "01", idKeluarga: "01HZABCDEF" });
	});

	it("menolak tanda tangan yang diubah", () => {
		const t = buatTokenPerbaikan("01", "01HZABCDEF");
		const dipalsukan = `${t.slice(0, -1)}${t.endsWith("A") ? "B" : "A"}`;
		expect(bacaTokenPerbaikan(dipalsukan)).toEqual({
			ok: false,
			alasan: "tanda_tangan",
		});
	});

	it("menolak payload yang ditukar antar-RT", () => {
		// Token RT 02 dipakai untuk mengaku RT 01: tanda tangan harus gagal.
		const t = buatTokenPerbaikan("02", "01HZABCDEF");
		const ditukar = t.replace(".02.", ".01.");
		expect(bacaTokenPerbaikan(ditukar).ok).toBe(false);
	});

	it("menolak token kedaluwarsa", () => {
		const t = buatTokenPerbaikan("01", "01HZABCDEF", new Date(0), 1000);
		expect(bacaTokenPerbaikan(t, new Date(2000))).toEqual({
			ok: false,
			alasan: "kedaluwarsa",
		});
	});

	it("menolak format yang bukan token kita", () => {
		for (const buruk of ["", "abc", "v1.01.01HZ.123", "v2.01.01HZ.1.ttd"]) {
			expect(bacaTokenPerbaikan(buruk).ok).toBe(false);
		}
	});

	it("membuat tautan absolut tanpa garis miring ganda", () => {
		expect(tautanPerbaikan("https://contoh.test/", "T")).toBe(
			"https://contoh.test/perbaikan/T",
		);
		expect(tautanPerbaikan("https://contoh.test", "T")).toBe(
			"https://contoh.test/perbaikan/T",
		);
	});
});
