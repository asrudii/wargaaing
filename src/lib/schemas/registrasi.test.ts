import { describe, expect, it } from "vitest";
import { klaimWargaSchema } from "./registrasi";

/**
 * Kontrak form "lengkapi data" (yang diisi pendaftar baru setelah daftar):
 *
 * - `id_rt` + `nama` WAJIB: tanpa keduanya Ketua RT tidak punya bahan memutuskan.
 * - `no_kk`, `nik`, `no_hp` OPSIONAL: warga sering belum pegang KK-nya, dan
 *   memaksa 16 digit di situ membuat orang berhenti di tengah pendaftaran.
 * - `no_hp` OPSIONAL tapi kalau diisi divalidasi KETAT: format nomor HP
 *   Indonesia (08xx/+628xx/628xx). Gaya menulis tetap longgar — spasi dan strip
 *   dibuang dulu lewat `normalizeHp` — jadi "0812-3456-7890" diterima,
 *   "abcdefghij" ditolak. Aturan "bebas karakter" dicabut atas permintaan:
 *   nomor HP yang tidak bisa dihubungi merugikan warga sendiri.
 */

const dasar = {
	id_rt: "01",
	nama: "Asep Rudi",
	no_kk: "",
	nik: "",
	no_hp: "",
};

describe("klaimWargaSchema — KK/NIK/HP opsional", () => {
	it("terima ketiganya kosong", () => {
		expect(klaimWargaSchema.safeParse(dasar).success).toBe(true);
	});

	it("id_rt tetap wajib", () => {
		const r = klaimWargaSchema.safeParse({ ...dasar, id_rt: "" });
		expect(r.success).toBe(false);
	});

	it("nama tetap wajib", () => {
		const r = klaimWargaSchema.safeParse({ ...dasar, nama: "" });
		expect(r.success).toBe(false);
	});

	it("KK/NIK 16 digit tetap diterima", () => {
		const r = klaimWargaSchema.safeParse({
			...dasar,
			no_kk: "1234567890123456",
			nik: "6543210987654321",
		});
		expect(r.success).toBe(true);
	});

	it("KK/NIK yang diisi tapi bukan 16 digit tetap DITOLAK", () => {
		expect(klaimWargaSchema.safeParse({ ...dasar, no_kk: "123" }).success).toBe(
			false,
		);
		expect(klaimWargaSchema.safeParse({ ...dasar, nik: "abc" }).success).toBe(
			false,
		);
	});
});

describe("klaimWargaSchema — no_hp ketat tapi gaya bebas", () => {
	it.each(["081234567890", "+62 812-3456-7890", "0812-3456-7890"])(
		"terima %s",
		(hp) => {
			expect(klaimWargaSchema.safeParse({ ...dasar, no_hp: hp }).success).toBe(
				true,
			);
		},
	);

	it("normalisasi +62/spasi/strip jadi 08xx", () => {
		const r = klaimWargaSchema.safeParse({
			...dasar,
			no_hp: "+62 812-3456-7890",
		});
		expect(r.success).toBe(true);
		if (r.success) expect(r.data.no_hp).toBe("081234567890");
	});

	it.each(["abcdefghij", "12345", "0812 3456 7890 ext 12"])(
		"tolak %s",
		(hp) => {
			expect(klaimWargaSchema.safeParse({ ...dasar, no_hp: hp }).success).toBe(
				false,
			);
		},
	);

	it("nilai kosong tetap boleh (opsional)", () => {
		expect(klaimWargaSchema.safeParse({ ...dasar, no_hp: "" }).success).toBe(
			true,
		);
	});
});
