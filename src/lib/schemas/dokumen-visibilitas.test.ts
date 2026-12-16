import { describe, expect, it } from "vitest";
import {
	terlihatTanpaAkun,
	VISIBILITAS_DOKUMEN,
	VISIBILITAS_PUBLIK,
} from "@/lib/schemas/dokumen";

/**
 * Mengunci bug "upload as public tapi tidak muncul di publik" (Udi 2026-09-28).
 *
 * Sebelum ini `VISIBILITAS_DOKUMEN` hanya berisi `["warga","pengurus"]`. Form
 * unggah menawarkan label "Warga (termasuk tanpa akun)" sehingga terlihat
 * seolah ada pilihan publik, padahal:
 *
 *   1. nilai `publik` TIDAK ADA di daftar sah,
 *   2. `/dokumen` berada di grup `(app)` (wajib login), dan
 *   3. `GET /api/v1/dokumen` menolak tanpa sesi dengan 401.
 *
 * Tes ini menjaga ketiganya: kalau `publik` dihapus lagi dari daftar sah,
 * atau `terlihatTanpaAkun` berubah jadi mengizinkan `warga` (yang berarti
 * dokumen dalam-RT bocor ke tamu), tes MERAH.
 */
describe("visibilitas dokumen", () => {
	it("mengenali 'publik' sebagai nilai sah", () => {
		expect(VISIBILITAS_DOKUMEN).toContain("publik");
		expect(VISIBILITAS_PUBLIK).toBe("publik");
	});

	it("tetap mengenali warga & pengurus (tidak menghapus nilai lama)", () => {
		expect(VISIBILITAS_DOKUMEN).toContain("warga");
		expect(VISIBILITAS_DOKUMEN).toContain("pengurus");
	});

	it("hanya 'publik' yang boleh dibuka tanpa akun", () => {
		expect(terlihatTanpaAkun("publik")).toBe(true);
		// Ini penjaga keamanan: dokumen warga/internal TIDAK boleh ikut terbuka
		// hanya karena halaman publik memakainya.
		expect(terlihatTanpaAkun("warga")).toBe(false);
		expect(terlihatTanpaAkun("pengurus")).toBe(false);
	});

	it("tidak pernah mengembalikan true untuk nilai tak dikenal", () => {
		// Cast sengaja: simulasikan data sheet lama/rusak.
		expect(terlihatTanpaAkun("" as never)).toBe(false);
		expect(terlihatTanpaAkun("umum" as never)).toBe(false);
	});
});
