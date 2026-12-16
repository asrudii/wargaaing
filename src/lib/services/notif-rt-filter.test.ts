import { describe, expect, it } from "vitest";
import { pendingUntukRt } from "@/lib/services/notifikasi";
import type { User } from "@/lib/sheets/users";

/** User minimal — hanya kolom yang dipakai filter. */
function u(status: User["status"], idRt: string | null): User {
	return {
		email: "a@b.c",
		nama: "",
		username: "",
		role: "warga",
		status,
		idKeluargaTerkait: null,
		idRt,
		isAktif: false,
		noKkKlaim: "",
		nikKlaim: "",
		namaKlaim: "",
		noHp: "",
		dibuatPada: "",
		diperbaruiPada: "",
	};
}

/**
 * Regression laporan 12 Sep: akun dicoba daftar di RT 01, tapi notifikasi
 * "1 warga menunggu persetujuan akun" muncul di dashboard RT 02 — antrean
 * lintas RT ikut terhitung karena tidak ada filter id_rt.
 */
describe("pendingUntukRt", () => {
	it("hanya menghitung pendaftar RT yang sama", () => {
		expect(pendingUntukRt(u("pending", "01"), "01")).toBe(true);
		expect(pendingUntukRt(u("pending", "02"), "01")).toBe(false);
	});

	it("idRt null (superadmin) melihat semua RT", () => {
		expect(pendingUntukRt(u("pending", "01"), null)).toBe(true);
		expect(pendingUntukRt(u("pending", "02"), null)).toBe(true);
	});

	it("akun aktif/ditolak tidak pernah masuk antrean", () => {
		expect(pendingUntukRt(u("aktif", "01"), "01")).toBe(false);
		expect(pendingUntukRt(u("ditolak", "01"), "01")).toBe(false);
	});

	it("pendaftar tanpa id_rt tidak bocor ke RT mana pun", () => {
		expect(pendingUntukRt(u("pending", null), "01")).toBe(false);
	});
});
