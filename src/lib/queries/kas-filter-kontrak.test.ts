import { describe, expect, it } from "vitest";
import { qsKas } from "@/lib/queries/kas";
import { bacaFilterKas, KAS_FILTER_PARAMS } from "@/lib/schemas/kas";

/**
 * Kontrak klien↔server filter kas (task t_4c035895). Yang dijaga:
 *  1. Yang ditulis klien (qsKas) PERSIS yang dibaca route (bacaFilterKas).
 *     Beda ejaan satu sisi = filter diam-diam tak jalan: URL tetap terkirim,
 *     server tak menemukan parameternya, dan pengurus melihat buku tak
 *     tersaring tanpa satu pun galat.
 *  2. Nilai kosong tidak ikut terkirim.
 *  3. `rt` bukan bagian dari filter — ia cakupan, dan hanya route yang boleh
 *     menambahkannya (lewat `withRtParam`).
 */
describe("filter kas: kode klien ↔ pembaca server", () => {
	it("bolak-balik utuh: tulis klien = baca server", () => {
		const f = {
			bulan: "2026-09",
			dari: "2026-09-01",
			sampai: "2026-09-30",
			jenis: "KELUAR",
			kategori: "OPERASIONAL",
		};
		const dibaca = bacaFilterKas(new URLSearchParams(qsKas(f)));
		expect(dibaca).toEqual(f);
	});

	it("nilai kosong / spasi tidak dikirim", () => {
		const qs = qsKas({ bulan: "", jenis: "   ", kategori: "IURAN" });
		expect(qs).toBe("kategori=IURAN");
		expect(bacaFilterKas(new URLSearchParams(qs))).toEqual({
			kategori: "IURAN",
		});
	});

	it("`rt` bukan filter — tak ditulis klien, tak dibaca server", () => {
		expect(KAS_FILTER_PARAMS).not.toContain("rt");
		// Walau URL memuat rt=, pembaca filter mengabaikannya (cakupan bukan
		// saringan: ia datang dari akun, bukan dari yang mengetik URL).
		expect(bacaFilterKas(new URLSearchParams("rt=02&jenis=MASUK"))).toEqual({
			jenis: "MASUK",
		});
	});

	it("nilai berkarakter khusus di-encode, tidak memecah query string", () => {
		const qs = qsKas({ kategori: "A&B=C" });
		expect(qs).toBe("kategori=A%26B%3DC");
		expect(bacaFilterKas(new URLSearchParams(qs)).kategori).toBe("A&B=C");
	});
});
