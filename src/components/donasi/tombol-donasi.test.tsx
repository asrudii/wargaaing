import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TombolDonasi } from "@/components/donasi/tombol-donasi";
import { TAUTAN_SAWERIA } from "@/lib/donasi-pembuat";

/**
 * Perilaku tombol donasi di HTML yang benar-benar dikirim ke warga.
 *
 * DIUBAH Udi 2026-09-28:
 *
 *  - "hardcode tolol", "mana button donasi?" → tautannya kini DITULIS DI KODE,
 *    bukan dari env. Karena itu tes "env kosong -> tidak ada tombol" DIBUANG:
 *    perilaku itulah yang membuat tombolnya hilang di staging.
 *  - "tombol donasi saya ... ngga usah muncul di pengurus" → ada prop `pengurus`.
 *
 * Yang dijaga:
 *
 *  1. **Tombolnya SELALU muncul untuk warga/tamu** — tidak boleh ada keadaan
 *     lain yang menghilangkannya.
 *  2. **TIDAK muncul untuk pengurus** — termasuk Ketua RW, yang sengaja bukan
 *     anggota `PENGURUS` tapi tetap pengurus di mata warga.
 *  3. **`rel="noopener noreferrer"`.** Bukan hiasan: tanpa itu halaman Saweria
 *     bisa mengakses `window.opener` milik aplikasi ini.
 */
describe("TombolDonasi", () => {
	it("warga/tamu -> SELALU merender tombol, tidak boleh kosong", () => {
		expect(renderToStaticMarkup(<TombolDonasi pengurus={false} />)).not.toBe(
			"",
		);
	});

	it("memuat tautan Saweria dengan target & rel aman", () => {
		const html = renderToStaticMarkup(
			<TombolDonasi pengurus={false} variasi="menu" />,
		);
		expect(html).toContain(TAUTAN_SAWERIA);
		expect(html).toContain('target="_blank"');
		expect(html).toContain("noopener");
		expect(html).toContain("noreferrer");
	});

	it("label berbunyi 'Dukung pembuat', bukan nama akun", () => {
		// Udi 2026-10-20: "tulisan buttonnya bukan dukung @asruday tapi dukung
		// pembuat". Nama akun Saweria tidak boleh muncul sebagai teks tombol;
		// ia tetap ada di title/aria untuk kejelasan tautan.
		const html = renderToStaticMarkup(
			<TombolDonasi pengurus={false} variasi="menu" />,
		);
		const username = TAUTAN_SAWERIA.slice("https://saweria.co/".length);
		expect(html).toContain("Dukung pembuat");
		expect(html).not.toContain(`>Dukung @${username}`);
	});

	it("gayanya MENONJOL, bukan tautan abu-abu yang tak terlihat", () => {
		// Regression 2026-10-18 (Udi: "buat tombolnya agak mencolok"): versi lama
		// variasi footer hanyalah <a> ber-`text-muted-foreground text-xs` yang
		// mewarisi warna dari pembungkusnya — tombolnya ada, tapi tak seorang pun
		// menyadarinya. Pil amber-nya sekarang SENGAJA di luar palet tema (tema
		// aplikasi hijau), jadi ini yang membuatnya terlihat.
		for (const variasi of ["footer", "menu"] as const) {
			const html = renderToStaticMarkup(
				<TombolDonasi pengurus={false} variasi={variasi} />,
			);
			expect(html).toContain("bg-amber-500");
			expect(html).toContain("rounded-full");
			expect(html).not.toContain("text-muted-foreground");
		}
	});

	it("variasi footer & menu dua-duanya memuat tautannya", () => {
		expect(
			renderToStaticMarkup(<TombolDonasi pengurus={false} variasi="footer" />),
		).toContain(TAUTAN_SAWERIA);
		expect(
			renderToStaticMarkup(<TombolDonasi pengurus={false} variasi="menu" />),
		).toContain(TAUTAN_SAWERIA);
	});

	it("PENGURUS -> tidak merender apa pun (Udi 2026-09-28)", () => {
		expect(renderToStaticMarkup(<TombolDonasi pengurus={true} />)).toBe("");
	});

	it("pengurus tetap kosong di SEMUA variasi", () => {
		expect(
			renderToStaticMarkup(<TombolDonasi pengurus={true} variasi="footer" />),
		).toBe("");
		expect(
			renderToStaticMarkup(<TombolDonasi pengurus={true} variasi="menu" />),
		).toBe("");
	});
});
