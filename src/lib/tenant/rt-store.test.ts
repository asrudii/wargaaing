import { beforeEach, describe, expect, it } from "vitest";
import { bacaRt, resetRt, setRtCache, useRtStore } from "./rt-store";

/**
 * Tes perilaku store RT — mengunci bug asli yang dilaporkan Udi:
 *
 *   "aku pindah dari akun ketua rt terus ke ketua rw. list nya masih rt"
 *
 * Penyebabnya: RT disimpan di variabel modul yang TIDAK mengenal akun, jadi
 * RT milik akun LAMA masih terpakai akun BARU -> queryKey ["donasi","02"] sudah
 * ada di cache -> yang tampil data RT 02 padahal sudah login sebagai RW.
 */
describe("rt-store — RT tidak bocor antar-akun", () => {
	beforeEach(() => resetRt());

	it("RT tersimpan dan terbaca", () => {
		setRtCache("02");
		expect(bacaRt()).toBe("02");
		expect(useRtStore.getState().rt).toBe("02");
	});

	it('"_all" diperlakukan sebagai agregat ("")', () => {
		setRtCache("_all");
		expect(bacaRt()).toBe("");
	});

	it("ganti AKUN membuang RT milik akun lama (inti bug)", () => {
		// Akun 1 = Ketua RT 02
		useRtStore.getState().sinkronAkun("ketua.rt02@uji.local", "02");
		expect(bacaRt()).toBe("02");

		// Ganti akun ke Ketua RW -> RT lama HARUS hilang
		useRtStore.getState().sinkronAkun("rw@uji.local");
		expect(bacaRt()).toBe(""); // <- dulu tetap "02" (bug)
		expect(useRtStore.getState().akun).toBe("rw@uji.local");
	});

	it("akun SAMA tidak menghapus RT (tidak membuang cache tanpa sebab)", () => {
		useRtStore.getState().sinkronAkun("ketua.rt02@uji.local", "02");
		useRtStore.getState().sinkronAkun("ketua.rt02@uji.local");
		expect(bacaRt()).toBe("02");
	});

	it("reset() membuang RT dan akun", () => {
		useRtStore.getState().sinkronAkun("a@uji.local", "03");
		resetRt();
		expect(bacaRt()).toBe("");
		expect(useRtStore.getState().akun).toBe("");
	});

	it("setRt tidak menyentuh identitas akun", () => {
		useRtStore.getState().sinkronAkun("a@uji.local", "01");
		setRtCache("07"); // bus switcher RT
		expect(bacaRt()).toBe("07");
		expect(useRtStore.getState().akun).toBe("a@uji.local");
	});
});
