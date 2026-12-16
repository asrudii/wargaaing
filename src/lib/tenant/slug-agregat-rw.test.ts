import { describe, expect, it } from "vitest";
import { ALL_SLUG, RW_SLUG, isAggregateMode } from "@/lib/tenant/active";

/**
 * Regresi: `selected_rt=_rw` — cookie yang DITULIS SENDIRI aplikasi ini
 * (api/v1/tenant/select) — dulu TIDAK dianggap cakupan jamak oleh
 * `isAggregateMode`. Akibatnya `_rw` jatuh ke jalur satu-RT, `findTenant("_rw")`
 * mengembalikan null, dan `resolveSessionTenant` melempar → HTTP 500 TANPA BODY
 * di /api/v1/dashboard/ringkasan untuk superadmin maupun akun `rw`.
 *
 * Ditemukan dari produksi lewat curl pemilik produk. Gejalanya "error sana
 * sini" karena tiap call-site harus menambal sendiri, dan yang lupa meledak.
 */
describe("isAggregateMode — cakupan jamak", () => {
	it("menganggap _all (seluruh registry) sebagai agregat", async () => {
		expect(await isAggregateMode(ALL_SLUG)).toBe(true);
	});

	it("menganggap _rw (seluruh wilayah RW) sebagai agregat", async () => {
		// INI yang dulu salah: `_rw` dianggap satu-RT → findTenant null → 500.
		expect(await isAggregateMode(RW_SLUG)).toBe(true);
	});

	it("menganggap slug kosong sebagai agregat (perilaku lama dipertahankan)", async () => {
		expect(await isAggregateMode("")).toBe(true);
	});

	it("TIDAK menganggap RT id biasa sebagai agregat", async () => {
		expect(await isAggregateMode("01")).toBe(false);
		expect(await isAggregateMode("02")).toBe(false);
	});

	it("_rw dan _all tetap nilai yang BERBEDA (batas wilayah tak boleh disamakan)", () => {
		expect(RW_SLUG).not.toBe(ALL_SLUG);
	});
});
