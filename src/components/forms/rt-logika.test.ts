import { describe, expect, it } from "vitest";
import { perluPilihRt, type RtPilihan, rtEfektif } from "./rt-logika";

const satu: RtPilihan[] = [
	{ id_rt: "01", nama_rt: "RT 01", rw: "03", kelurahan: "Cikalong" },
];
const dua: RtPilihan[] = [
	...satu,
	{ id_rt: "02", nama_rt: "RT 02", rw: "03", kelurahan: "Cikalong" },
];

/**
 * Kontrak yang menahan langkah 1 form /daftar-kk.
 *
 * Bug nyata di staging (terbukti dengan browser): registry cuma punya 1 RT →
 * pemilih RT disembunyikan (memang niatnya) → `pubPilih` tetap "" karena tidak
 * ada yang bisa memilih → efek "kembalikan ke step 0" membaca `!pubPilih` dan
 * MERESET langkah setiap kali warga menekan Lanjut. Form macet senyap: 6 klik,
 * tidak ada pesan error, tidak ada error konsol.
 *
 * Yang benar: yang menentukan "RT sudah ada atau belum" adalah RT EFEKTIF —
 * satu-satunya RT terdaftar sudah otomatis terpilih walau tak tersimpan.
 */
describe("perluPilihRt", () => {
	it("1 RT terdaftar: TIDAK perlu memilih (sudah otomatis)", () => {
		expect(perluPilihRt(satu, "")).toBe(false);
		expect(rtEfektif(satu, "")).toBe("01");
	});

	it("1 RT terdaftar: tidak perlu memilih walau nilai tersimpan kosong — inti bug T5", () => {
		// Inilah yang dulu memblokir: `!pubPilih` true padahal RT efektif ada.
		expect(rtEfektif(satu, "")).not.toBe("");
		expect(perluPilihRt(satu, "")).toBe(false);
	});

	it("banyak RT + belum pilih: PERLU memilih (jangan tebak RT orang)", () => {
		expect(perluPilihRt(dua, "")).toBe(true);
	});

	it("banyak RT + sudah pilih: tidak perlu lagi", () => {
		expect(perluPilihRt(dua, "02")).toBe(false);
	});

	it("registry belum dimuat (null): jangan blokir — tunggu, bukan gagal", () => {
		expect(perluPilihRt(null, "")).toBe(false);
	});

	it("registry kosong: tidak ada yang bisa dipilih", () => {
		expect(perluPilihRt([], "")).toBe(false);
	});
});
