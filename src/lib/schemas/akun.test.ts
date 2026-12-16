import { describe, expect, it } from "vitest";
import { masukSchema } from "./akun";

/**
 * Kontrak: nama field form masuk HARUS sama persis dengan kunci di
 * `Credentials({ credentials: { … } })` pada `lib/auth/index.ts`.
 *
 * Auth.js menyalurkan objek kredensial apa adanya ke `authorize()`. Beda satu
 * huruf (`kata_sandi` vs `password`) membuat `safeParse` menolak SEMUA input
 * sebagai tak valid → login selalu gagal, tanpa pesan apa pun di layar, dan
 * tidak ada error di log. Persis bug yang sudah pernah terjadi di sini.
 */
describe("masukSchema", () => {
	it("menerima kunci `password`, bukan `kata_sandi`", () => {
		const ok = masukSchema.safeParse({
			identitas: "budi",
			password: "Rahasia123",
		});
		expect(ok.success).toBe(true);
	});

	it("menolak payload yang memakai `kata_sandi`", () => {
		const salah = masukSchema.safeParse({
			identitas: "budi",
			kata_sandi: "Rahasia123",
		});
		expect(salah.success).toBe(false);
	});

	it("menolak identitas terlalu pendek atau kosong", () => {
		expect(
			masukSchema.safeParse({ identitas: "ab", password: "Rahasia123" })
				.success,
		).toBe(false);
		expect(
			masukSchema.safeParse({ identitas: "   ", password: "Rahasia123" })
				.success,
		).toBe(false);
	});
});
