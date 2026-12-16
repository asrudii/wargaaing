import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Batas peran halaman donasi — dijaga di level SUMBER, bukan render.
 *
 * DIUBAH Udi 2026-09-30: "donasi saya itu cuma buat warga". Tombol
 * "Donasi Saya" ada di halaman /donasi (pengurus) persis seperti di
 * /donasi-warga, sehingga ketua & sekretaris melihat pintu ke riwayat donasi
 * pribadi — padahal itu urusan warga.
 *
 * Komentar DIBUANG sebelum diperiksa: komentar justru menjelaskan kenapa
 * tombolnya tidak ada, jadi menyebut "/donasi-saya" di sana itu wajar —
 * yang harus bersih adalah KODE-nya.
 *
 * Yang dijaga:
 *
 *  1. `/donasi` (halaman pengurus) TIDAK boleh menautkan ke `/donasi-saya`.
 *  2. `/donasi-warga` (halaman warga) TETAP punya tombolnya.
 *  3. Rute `/donasi-saya` sendiri TIDAK dihapus — notifikasi status donasi
 *     menautkan ke sana untuk semua peran (`notifikasi.ts`).
 */

/** Buang komentar blok & baris, supaya teks penjelas tak dianggap kode. */
const hanyaKode = (sumber: string) =>
	sumber
		.replace(/\/\*[\s\S]*?\*\//g, "") // /* ... */
		.replace(/^\s*\/\/.*$/gm, "") // // ...
		.replace(/^\s*\{\/\*[\s\S]*?\*\/\}$/gm, ""); // {/* ... */}

const baca = (...bagian: string[]) =>
	hanyaKode(readFileSync(join(process.cwd(), ...bagian), "utf8"));

describe("batas peran halaman donasi", () => {
	it("/donasi (pengurus) TIDAK menautkan ke /donasi-saya", () => {
		expect(baca("src", "app", "(app)", "donasi", "page.tsx")).not.toContain(
			"/donasi-saya",
		);
	});

	it("/donasi (pengurus) tidak lagi memuat label tombol 'Donasi Saya'", () => {
		expect(baca("src", "app", "(app)", "donasi", "page.tsx")).not.toContain(
			"Donasi Saya",
		);
	});

	it("/donasi-warga (warga) TETAP punya tombol 'Donasi Saya'", () => {
		const kode = baca("src", "app", "(app)", "donasi-warga", "page.tsx");
		expect(kode).toContain("/donasi-saya");
		expect(kode).toContain("Donasi Saya");
	});

	it("rute /donasi-saya tetap hidup — notifikasi menautkan ke sana", () => {
		expect(baca("src", "lib", "services", "notifikasi.ts")).toContain(
			'"/donasi-saya"',
		);
	});

	it("/donasi-saya bukan entri nav untuk peran mana pun", () => {
		const entriNav = baca("src", "components", "shell", "nav-items.ts")
			.split("\n")
			.filter((b) => /^\s*href:\s*"/.test(b))
			.join("\n");
		expect(entriNav).not.toContain("/donasi-saya");
	});
});
