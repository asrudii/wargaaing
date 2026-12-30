import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Tab `dokumen` GLOBAL, bukan per-RT (keputusan Udi 2026-09-28).
 *
 * "buat di sheet yang general atau management seperti user bro. user juga kalo
 * gak salah ngga disimpen di tiap sheet rt."
 *
 * Tes ini menjaga pola itu tetap ada: setiap akses tab `dokumen` HARUS dibungkus
 * `runWithRegistry`. Tanpa bungkusan itu `activeSpreadsheetId()` dipakai, yang
 * melempar AggregateModeError untuk ketua RW — dan itulah bug yang membuat
 * pengurus RW sama sekali tidak bisa mengunggah/menghapus dokumen.
 */
const SRC = readFileSync("src/lib/services/dokumen.ts", "utf8");

describe("tab dokumen global (sheet management)", () => {
	it("setiap baca/tulis tab dokumen dibungkus runWithRegistry", () => {
		// Semua panggilan yang menyentuh Sheets harus di dalam konteks registry.
		const jumlahRegistry = (SRC.match(/runWithRegistry\(/g) ?? []).length;
		expect(jumlahRegistry).toBeGreaterThanOrEqual(7);

		// Tidak boleh ada lagi pembacaan agregat per-RT untuk dokumen.
		expect(SRC).not.toContain("aggregateFlat(");
	});

	it("listDokumen membaca satu tab global, bukan menggabung per-RT", () => {
		expect(SRC).toMatch(
			/runWithRegistry\(\(\) => getAllOpsional\(TAB_DOKUMEN\)\)/,
		);
	});

	it("kuota dihitung dari satu tab yang sama", () => {
		expect(SRC).toMatch(/export async function totalUkuranSemuaRt/);
	});

	it("id_rt diperlakukan sebagai kolom audit, bukan pemilih spreadsheet", () => {
		// `_id_rt` hanyalah proyeksi aggregateFlat yang sudah tidak dipakai.
		// Cari KODE-nya, bukan komentar yang menjelaskan kenapa ia ditinggalkan.
		const kode = SRC.split("\n")
			.filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"))
			.join("\n");
		expect(kode).not.toMatch(/r\._id_rt/);
	});

	/**
	 * BUG NYATA (terbukti di server lokal 2026-09-28): baris unggahan pengurus
	 * RW tersimpan `id_rt="_rw"`, lalu `getDokumenSemuaRt` memanggil
	 * `findTenant("_rw")` → null → SETIAP unduh & hapus dijawab 404.
	 *
	 * Dua hal yang dijaga di sini:
	 *  1) baris ber-id_rt tak dikenal tetap DIBACA (tenant boleh null) — tidak 404;
	 *  2) daftar slug agregat tidak ditulis ulang di call-site: pakai
	 *     `isAggregateMode`, sebab dulu hanya `ALL_SLUG` yang dicek sehingga
	 *     `_rw` lolos sebagai RT biasa.
	 */
	it("getDokumenSemuaRt tidak menggagalkan baris ber-id_rt tak dikenal", () => {
		const mulai = SRC.indexOf("export async function getDokumenSemuaRt");
		const badan = SRC.slice(mulai, SRC.indexOf("\nexport ", mulai + 10));
		expect(badan).not.toMatch(/if \(!tenant\) return null/);
		expect(badan).toMatch(/tenant: tenant \?\? null/);
	});

	it("route dokumen memakai isAggregateMode, bukan menyebut ALL_SLUG sendiri", () => {
		const route = readFileSync(
			new URL("../../app/api/v1/dokumen/route.ts", import.meta.url),
			"utf8",
		);
		// Buang komentar dulu: penjelasan bug-nya memang MENYEBUT pola lama itu.
		const kode = route
			.split("\n")
			.filter((l) => {
				const t = l.trim();
				return !t.startsWith("//") && !t.startsWith("*");
			})
			.join("\n");
		expect(kode).not.toMatch(/idRt === ALL_SLUG/);
		expect(kode).toMatch(/await isAggregateMode\(idRt\)/);
	});
});
