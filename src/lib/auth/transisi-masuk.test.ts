import { afterEach, describe, expect, it, vi } from "vitest";
import { masukKeDasbor } from "./transisi-masuk";

/**
 * Pagar PERILAKU untuk satu baris paling menentukan di alur masuk.
 *
 * KENAPA ada, padahal cuma satu baris
 * -----------------------------------
 * Baris ini menentukan apakah akun yang baru masuk melihat data miliknya
 * sendiri atau data pemilik sebelumnya. Ia pernah salah dan TIDAK terdeteksi
 * selama 10 hari — dan yang membuatnya lolos adalah pagar lama yang hanya
 * mencocokkan TEKS SUMBER (mencari `qc.clear()` di sebuah komponen) sementara
 * komponen itu sendiri tidak pernah bisa jalan. Pagar seperti itu hijau tanpa
 * membuktikan apa pun.
 *
 * Di sini yang diuji adalah EFEKNYA: memanggil `masukKeDasbor()` harus
 * memicu muat ulang DOKUMEN PENUH (`window.location.replace`), karena hanya
 * itu yang membuang seluruh memori tab — cache React Query, store zustand RT,
 * dan Router Cache Next sekaligus.
 */
describe("masukKeDasbor — transisi setelah kredensial diterima", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("memuat ulang dokumen penuh, bukan navigasi lunak router", () => {
		const replace = vi.fn();
		vi.stubGlobal("window", { location: { replace } });

		masukKeDasbor();

		expect(replace).toHaveBeenCalledTimes(1);
		expect(replace).toHaveBeenCalledWith("/dashboard");
	});

	it("memakai `replace`, bukan `assign` — tombol back tidak kembali ke /masuk", () => {
		const replace = vi.fn();
		const assign = vi.fn();
		vi.stubGlobal("window", { location: { replace, assign } });

		masukKeDasbor();

		expect(replace).toHaveBeenCalledTimes(1);
		expect(assign).not.toHaveBeenCalled();
	});

	it("menghormati tujuan alternatif kalau dipanggil dengan argumen", () => {
		const replace = vi.fn();
		vi.stubGlobal("window", { location: { replace } });

		masukKeDasbor("/kas");

		expect(replace).toHaveBeenCalledWith("/kas");
	});
});
