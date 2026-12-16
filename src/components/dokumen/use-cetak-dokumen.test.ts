import { describe, expect, it } from "vitest";

/**
 * Kenapa ada test ini: cetak dokumen lewat `blob:` + `window.open`, bukan
 * `window.open(urlUnduh)` langsung. Alasannya route unduh mengirim
 * `content-disposition: attachment`, jadi peramban mengunduh berkasnya dan
 * `print()` pada tab itu tidak ada gunanya. Perilaku itu halus dan gampang
 * "diperbaiki" jadi rusak oleh orang yang tidak tahu konteksnya.
 *
 * Yang dikunci di sini:
 *  - berkas diambil lewat route ber-guard, bukan URL penyimpanan
 *  - tab baru dibuka SEBELUM await (kalau tidak, pemblokir pop-up menolak)
 *  - URL unduh TIDAK memuat `?rt=` — dokumen shared, route mencari sendiri
 *  - pop-up diblokir -> pesan yang bisa ditindaklanjuti, bukan gagal senyap
 */

describe("useCetakDokumen — kontrak sumber", () => {
	it("tidak menyentuh URL penyimpanan langsung", async () => {
		const fs = await import("node:fs/promises");
		const src = await fs.readFile(
			"src/components/dokumen/use-cetak-dokumen.ts",
			"utf8",
		);
		// Harus lewat route ber-guard; kalau ada URL r2/penyimpanan, guard-nya dilangkahi.
		expect(src).toContain("/api/v1/dokumen/");
		expect(src).not.toMatch(/https?:\/\/[^"']*r2\.dev/);
		expect(src).not.toMatch(/\.r2\.cloudflarestorage\.com/);
	});

	// DIUBAH 2026-09-28 (Udi): dulu URL unduh disusun dengan `withRtParam`,
	// jadi `?rt=` ikut saat RT tertentu dipilih. Sejak dokumen jadi SHARED
	// ("tidak usah ada filter per RT") parameter itu dibuang — route unduh
	// mencari dokumennya sendiri dan hanya memeriksa visibilitas.
	it("tidak menyisipkan ?rt= ke URL unduh (dokumen shared)", async () => {
		const fs = await import("node:fs/promises");
		const src = await fs.readFile(
			"src/components/dokumen/use-cetak-dokumen.ts",
			"utf8",
		);
		expect(src).not.toContain("withRtParam");
		expect(src).not.toMatch(/unduh\?rt=/);
	});

	it("membuka tab baru SEBELUM await (peramban memblokir pop-up sesudahnya)", async () => {
		const fs = await import("node:fs/promises");
		const src = await fs.readFile(
			"src/components/dokumen/use-cetak-dokumen.ts",
			"utf8",
		);
		const iBuka = src.indexOf('window.open("", "_blank")');
		const iAwait = src.indexOf("await fetch(");
		expect(iBuka).toBeGreaterThan(-1);
		expect(iAwait).toBeGreaterThan(-1);
		expect(iBuka).toBeLessThan(iAwait);
	});

	it("memberi tahu saat pop-up diblokir, bukan gagal senyap", async () => {
		const fs = await import("node:fs/promises");
		const src = await fs.readFile(
			"src/components/dokumen/use-cetak-dokumen.ts",
			"utf8",
		);
		expect(src).toMatch(/memblokir tab baru/);
	});
});
