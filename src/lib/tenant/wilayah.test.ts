import { describe, expect, it } from "vitest";
import { labelWilayah, type WilayahBawaan, wilayahUntuk } from "./wilayah";

/**
 * Label wilayah 12 Sep: superadmin tidak punya id_rt tetap, jadi `wilayahUntuk`
 * jatuh ke env NEXT_PUBLIC_RT dan hero berbunyi "Superadmin · RT 02 / RW 03"
 * padahal switcher mengatakan "Semua RT". Env menunjuk RT tetangga.
 */
const bawaan: WilayahBawaan = {
	rt: "02",
	rw: "03",
	kelurahan_desa: "Cikalong",
	kecamatan: "Cikalong Wetan",
	kabupaten_kota: "Bandung Barat",
	provinsi: "Jawa Barat",
};

describe("wilayahUntuk — mode aggregate (superadmin Semua RT)", () => {
	it("mode aggregate tidak memakai RT env", () => {
		const w = wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan, {
			aggregate: true,
		});
		expect(w.rt).toBe("");
		expect(w.rw).toBe("");
		expect(w.nama).toBe("Semua RT");
	});

	it("labelWilayah mode aggregate = nama, tanpa nomor RT", () => {
		const w = wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan, {
			aggregate: true,
		});
		expect(labelWilayah(w)).toBe("Semua RT");
	});

	it("wilayah level-kelurahan tetap dari env saat aggregate", () => {
		const w = wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan, {
			aggregate: true,
		});
		expect(w.kecamatan).toBe("Cikalong Wetan");
		expect(w.kota).toBe("Bandung Barat");
	});

	it("tanpa aggregate, perilaku lama dipertahankan (mode satu RT)", () => {
		const w = wilayahUntuk(null, null, bawaan);
		expect(w.rt).toBe("02");
	});
});

describe("wilayahUntuk — RT tetap dari akun", () => {
	it("memakai RT pengguna, bukan nilai bawaan env", () => {
		const w = wilayahUntuk(
			"01",
			{ namaRt: "RT 01", rw: "03", kelurahan: "Cikalong" },
			bawaan,
		);
		expect(labelWilayah(w)).toBe("RT 01 / RW 03");
		expect(w.nama).toBe("RT 01");
	});

	it("nama RT cadangan bila registry tidak mengisi nama_rt", () => {
		expect(wilayahUntuk("07", { namaRt: "" }, bawaan).nama).toBe("RT 07");
	});

	it("rw/kelurahan dari registry menang atas env", () => {
		const w = wilayahUntuk("05", { rw: "09", kelurahan: "Mekarsari" }, bawaan);
		expect(w.rw).toBe("09");
		expect(w.kelurahan).toBe("Mekarsari");
	});

	it("aggregate tanpa nama dari registry tetap jatuh ke 'Semua RT'", () => {
		const w = wilayahUntuk(null, { namaRt: "" }, bawaan, { aggregate: true });
		expect(w.nama).toBe("Semua RT");
	});
});
