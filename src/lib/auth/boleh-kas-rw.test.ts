import { describe, expect, it } from "vitest";
import { bolehLihatKasRw } from "@/lib/auth/roles";

/**
 * Pin pagar buku kas RW.
 *
 * Udi 2026-09-28: buku RW berdiri sendiri dan PRIVAT — "private untuk RW
 * seperti per RT". Yang paling penting di sini bukan bahwa `rw` boleh, tapi
 * bahwa peran lain TIDAK boleh: satu peran lolos = warga melihat uang RW.
 */
describe("bolehLihatKasRw — pagar buku kas RW", () => {
	it("rw boleh", () => {
		expect(bolehLihatKasRw("rw")).toBe(true);
	});

	it("superadmin boleh (pemeliharaan)", () => {
		expect(bolehLihatKasRw("superadmin")).toBe(true);
	});

	it("warga DITOLAK — kas RW bukan kasnya", () => {
		expect(bolehLihatKasRw("warga")).toBe(false);
	});

	it("pengurus RT DITOLAK — mereka mengurus kas RT, bukan kas RW", () => {
		expect(bolehLihatKasRw("ketua")).toBe(false);
		expect(bolehLihatKasRw("sekretaris")).toBe(false);
	});

	it("tanpa peran (belum login) DITOLAK", () => {
		expect(bolehLihatKasRw(undefined)).toBe(false);
	});
});
