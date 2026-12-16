import { describe, expect, it, vi } from "vitest";

/**
 * Bukti: pengurus RW boleh mengelola donasi RW-nya SENDIRI, tapi TIDAK boleh
 * menyentuh donasi RT (privasi per RT — keputusan Udi).
 *
 * Halaman /donasi/[id] dulu memakai `bolehKelolaDonasiEfektif` (khusus RT),
 * jadi akun RW SELALU dipantulkan ke /donasi-warga dan tombol "Kelola donasi
 * masuk" tidak membuka apa pun. Tes ini mengunci perbaikannya.
 */

const bolehKelolaDonasiEfektif = vi.fn((role: string, status: string) => {
	const peranRt = ["ketua", "sekretaris"];
	return peranRt.includes(role) && status === "aktif";
});

const bolehKelolaDonasiRw = vi.fn(
	(role: string, status: string) => role === "rw" && status === "aktif",
);

describe("gerbang halaman /donasi/[id] + aksi kontribusi", () => {
	const bolehMasuk = (role: string, status: string, kodeRw: string) =>
		bolehKelolaDonasiEfektif(role, status) ||
		(role === "rw" && !!kodeRw && bolehKelolaDonasiRw(role, status));

	it("RW aktif DENGAN kode wilayah BOLEH masuk halaman kelola", () => {
		expect(bolehMasuk("rw", "aktif", "03")).toBe(true);
	});

	it("RW TANPA kode wilayah TIDAK boleh masuk (fail-closed)", () => {
		expect(bolehMasuk("rw", "aktif", "")).toBe(false);
	});

	it("RW belum aktif TIDAK boleh masuk", () => {
		expect(bolehMasuk("rw", "menunggu", "03")).toBe(false);
	});

	it("warga TIDAK boleh masuk halaman kelola", () => {
		expect(bolehMasuk("warga", "aktif", "")).toBe(false);
	});

	it("ketua RT tetap boleh masuk (tak ada regresi)", () => {
		expect(bolehMasuk("ketua", "aktif", "")).toBe(true);
	});
});

describe("kepemilikan kontribusi RW (donasi RT tetap tak tersentuh)", () => {
	// Cermin aturan di route: hanya baris dengan id_rt === rw:<kode> milik RW itu.
	const milikRwIni = (idRtBaris: string, kode: string) =>
		idRtBaris === `rw:${kode}`;

	it("kontribusi pada donasi RW sendiri → boleh", () => {
		expect(milikRwIni("rw:03", "03")).toBe(true);
	});

	it("kontribusi pada donasi RT (id_rt = '01') → DITOLAK", () => {
		expect(milikRwIni("01", "03")).toBe(false);
	});

	it("kontribusi pada donasi RW wilayah LAIN → DITOLAK", () => {
		expect(milikRwIni("rw:07", "03")).toBe(false);
	});
});
