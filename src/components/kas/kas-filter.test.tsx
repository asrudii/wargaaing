import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	KasFilter,
	KasFilterPil,
	labelRentang,
} from "@/components/kas/kas-filter";

/**
 * Pin UI filter kas (task t_4c035895, pola "1 tombol popover" §7).
 *
 * Yang dijaga bukan tampilannya, tapi dua hal yang gampang rusak diam-diam:
 *  1. Popover benar-benar bisa dirender (pohon komponen utuh — kalau impor
 *     atau tipe propnya salah, ini yang menangkapnya lebih dulu).
 *  2. Pil saringan hanya muncul saat ADA saringan. Pil yang muncul di keadaan
 *     bersih membuat pengurus mengira bukunya tersaring padahal tidak.
 */
const html = (f: Parameters<typeof KasFilter>[0]["filter"]) =>
	renderToStaticMarkup(<KasFilter filter={f} onChange={() => {}} />);

describe("KasFilter", () => {
	it("tombol Filter selalu ada, tanpa penghitung saat belum ada saringan", () => {
		const out = html({});
		expect(out).toContain("Filter");
		expect(out).toContain('aria-label="Filter kas"');
	});

	it("penghitung saringan muncul saat jenis dipilih", () => {
		expect(html({})).not.toContain("rounded-full bg-primary font-semibold");
		expect(html({ jenis: "MASUK" })).toContain(
			"rounded-full bg-primary font-semibold",
		);
	});

	it("rentang tanggal dihitung SATU saringan, bukan dua", () => {
		// dari + sampai = satu dimensi "rentang"; dua akan melebih-lebihkan.
		const out = html({ dari: "2026-09-01", sampai: "2026-09-15" });
		expect(out).toContain(">1<");
	});
});

describe("KasFilterPil", () => {
	it("tanpa saringan → tak merender apa pun", () => {
		expect(
			renderToStaticMarkup(<KasFilterPil filter={{}} onChange={() => {}} />),
		).toBe("");
	});

	it("saringan aktif tampil sebagai pil yang bisa dilepas", () => {
		const out = renderToStaticMarkup(
			<KasFilterPil
				filter={{ jenis: "KELUAR", kategori: "SOSIAL" }}
				onChange={() => {}}
			/>,
		);
		expect(out).toContain("Keluar");
		expect(out).toContain("sosial");
		// Pil = <button>; tanpa itu saringan tak bisa dilepas dari luar popover.
		expect(out).toContain("<button");
	});

	it("rentang tanggal jadi satu pil gabungan, dalam bentuk yang dibaca manusia", () => {
		const out = renderToStaticMarkup(
			<KasFilterPil
				filter={{ dari: "2026-09-01", sampai: "2026-09-15" }}
				onChange={() => {}}
			/>,
		);
		// ISO mentah pernah tampil di sini. Yang dikirim ke server bukan yang
		// harus dibaca pengurus — dan `not.toContain` menjaga keduanya tidak
		// kembali hidup berdampingan.
		expect(out).toContain("1 September 2026 – 15 September 2026");
		expect(out).not.toContain("2026-09-01");
	});
});

describe("labelRentang", () => {
	it("dua sisi, satu sisi, tanpa sisi", () => {
		expect(labelRentang("2026-09-01", "2026-09-15")).toBe(
			"1 September 2026 – 15 September 2026",
		);
		expect(labelRentang("2026-09-01")).toBe("sejak 1 September 2026");
		expect(labelRentang(undefined, "2026-09-15")).toBe(
			"sampai 15 September 2026",
		);
		expect(labelRentang()).toBe("");
	});

	it("tanggal tak terbaca tampil apa adanya, bukan teks kosong", () => {
		expect(labelRentang("bukan-tanggal")).toBe("sejak bukan-tanggal");
	});
});

/**
 * Pagar keputusan produk: /kas punya SATU kontrol periode.
 *
 * Penjaga ini sengaja sempit dan berbasis sumber — bukan karena itu cara
 * terbaik menguji UI, tapi karena yang mau dicegah bukan perilaku, melainkan
 * KEMBALINYA dua kontrol yang saling menimpa. `aria-label="Bulan` adalah tanda
 * penggeser itu, dan `toISOString().slice(0, 7)` adalah tanda bug WIB-nya
 * (tanggal lokal → UTC = mundur 7 jam = bulan sebelumnya). Catatan sejarah di
 * komentar tetap boleh menyebut bulan; yang dijaga di sini penandanya.
 */
describe("kas-directory: hanya satu kontrol periode", () => {
	const sumber = readFileSync(
		join(process.cwd(), "src/components/kas/kas-directory.tsx"),
		"utf8",
	);

	it("tidak ada penggeser bulan di /kas", () => {
		expect(sumber).not.toContain('aria-label="Bulan');
		expect(sumber).not.toContain("setBulan");
		// Tanda bug zona waktu: tanggal lokal dipindah ke UTC lalu dipotong.
		expect(sumber).not.toContain("toISOString().slice(0, 7)");
	});

	it("rentang tanggal tetap satu-satunya sumber periode", () => {
		expect(sumber).toContain("labelRentang(saring.dari, saring.sampai)");
		expect(sumber).toContain("useKasList(saring)");
	});

	it("halaman dibuka pada BULAN BERJALAN, dihitung lokal", () => {
		expect(sumber).toContain("rentangBulan(bulanSekarang())");
		// Bukan bulan UTC: `toISOString()` di sini akan menggeser sebulan di WIB.
		expect(sumber).not.toMatch(/saringanAwal[\s\S]{0,200}toISOString/);
	});
});
