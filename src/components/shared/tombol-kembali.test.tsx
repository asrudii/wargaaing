import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TombolKembali } from "@/components/shared/tombol-kembali";

/**
 * Pin tombol Kembali (permintaan Udi 13 Sep 2026: "semua tombol Kembali harus
 * ada di atas bukan dibawah, coba seragamkan").
 *
 * Yang dijaga:
 *  1. SELALU ikon lucide, bukan glyph teks "←". Glyph dirender beda-beda
 *     tergantung font, jadi lebarnya bergeser antar-perangkat.
 *  2. Tinggi 44px (`h-11`) — target sentuh. Sebelumnya `size="sm"` = 32px.
 *  3. `-ml-3 px-3` supaya teksnya rata dengan tepi kiri judul di bawahnya.
 *  4. href benar-benar terpakai, bukan cuma diterima sebagai prop.
 */
const html = (props: Parameters<typeof TombolKembali>[0]) =>
	renderToStaticMarkup(<TombolKembali {...props} />);

describe("TombolKembali", () => {
	it("ikon lucide, bukan glyph teks", () => {
		const out = html({ href: "/x", label: "Kembali" });
		expect(out).toContain("<svg");
		expect(out).not.toContain("←");
	});

	it("tinggi 44px (target sentuh), bukan 32px", () => {
		const out = html({ href: "/x", label: "Kembali" });
		expect(out).toContain("h-11");
		expect(out).not.toContain("h-8");
	});

	it("rata kiri dengan judul (-ml-3 px-3)", () => {
		const out = html({ href: "/x", label: "Kembali" });
		expect(out).toContain("-ml-3");
		expect(out).toContain("px-3");
	});

	it("href terpakai, bukan diabaikan", () => {
		expect(html({ href: "/keluarga", label: "Kembali" })).toContain(
			'href="/keluarga"',
		);
	});

	it("label tampil apa adanya tanpa labelPendek", () => {
		const out = html({ href: "/x", label: "Kembali ke Daftar KK" });
		expect(out).toContain("Kembali ke Daftar KK");
		expect(out).not.toContain("sm:hidden");
	});

	it("labelPendek dipakai di layar sempit saja (2 span, bukan 1)", () => {
		const out = html({
			href: "/x",
			label: "Kembali ke beranda",
			labelPendek: "Beranda",
		});
		expect(out).toContain("hidden sm:inline");
		expect(out).toContain("sm:hidden");
		expect(out).toContain("Kembali ke beranda");
		expect(out).toContain("Beranda");
	});
});
