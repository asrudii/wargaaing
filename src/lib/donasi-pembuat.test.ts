import { describe, expect, it } from "vitest";
import { infoDonasi } from "@/lib/donasi-pembuat";

/**
 * Aturan tombol donasi pembuat.
 *
 * DIUBAH Udi 2026-09-28 ("hardcode tolol", "mana button donasi?"): tautannya
 * sekarang DITULIS DI KODE, bukan dibaca dari env.
 *
 * Yang dijaga, dari yang paling mudah dilanggar:
 *
 *  1. **Selalu aktif.** Tombolnya harus SELALU muncul — Udi menilai tampilannya
 *     di staging, dan env Vercel tidak bisa diubah tanpa login + redeploy.
 *  2. **Hanya saweria.co** — mencegah tautan nyasar ke domain lain. Tautannya
 *     di-hardcode, jadi ini penjaga kalau nanti diganti dengan seenaknya.
 *  3. **Username terurai benar** untuk label "Dukung @nama".
 *  4. **Tidak ada `id_rt`/tenant** — donasi ini untuk pembuat, bukan kas RT.
 */
describe("infoDonasi", () => {
	it("selalu aktif — tombol TIDAK boleh hilang", () => {
		const d = infoDonasi();
		expect(d.aktif).toBe(true);
		expect(d.tautan).not.toBeNull();
		expect(d.username).not.toBeNull();
	});

	it("tautan menunjuk ke saweria.co, bukan domain lain", () => {
		const d = infoDonasi();
		expect(d.tautan.startsWith("https://saweria.co/")).toBe(true);
		expect(d.tautan).not.toContain("http://");
		expect(d.tautan).not.toContain("www.");
	});

	it("username terurai dari tautan (dipakai label 'Dukung @nama')", () => {
		const d = infoDonasi();
		expect(d.username).toBe(d.tautan.slice("https://saweria.co/".length));
		expect(d.username?.length).toBeGreaterThan(0);
	});

	it("belum ada jejak tenant kas RT di modul ini", () => {
		const d = infoDonasi();
		expect(JSON.stringify(d)).not.toMatch(/id_?rt|tenant/i);
	});

	it("nama env historis dihapus — tautan kini di-hardcode", async () => {
		// Dulu ada ENV_TAUTAN_DONASI. Dibuang Udi 2026-09-28 ("hardcode tolol"):
		// env Vercel menuntut login + redeploy, sementara yang dibutuhkan cuma
		// tombolnya kelihatan. Tes ini menjaga agar env-nya tidak diam-diam
		// dihidupkan lagi dan membuat tombolnya hilang di staging.
		const modul = await import("@/lib/donasi-pembuat");
		expect(Object.keys(modul)).not.toContain("ENV_TAUTAN_DONASI");
	});
});
