import { describe, expect, it } from "vitest";
import { bolehApprove, jangkauanSah } from "@/lib/auth/roles";

/**
 * Mirror logika hitung badge pending-count (route users/pending-count).
 * Kontrak: pengurus RT X hanya menghitung pendaftar yang MENGKLAIM X —
 * pendaftar tanpa id_rt tidak dihitung di RT mana pun (badge bocor ke
 * RT lain kalau dihitung). Superadmin tanpa id_rt melihat semua.
 */
function hitungPending(
	users: { status: string; idRt: string | null }[],
	aktorIdRt: string,
): number {
	return users.filter(
		(u) => u.status === "pending" && (!aktorIdRt || u.idRt === aktorIdRt),
	).length;
}

/**
 * REGRESI (review 13 Sep): `aktorIdRt` kosong = "semua RT". Route kini
 * menolaknya lebih dulu lewat `jangkauanSah`, jadi cabang `!aktorIdRt`
 * di atas hanya tercapai oleh pengelola aplikasi.
 */
function badgeUntuk(
	role: string,
	idRt: string | null,
	users: { status: string; idRt: string | null }[],
): number | "DITOLAK" {
	if (!jangkauanSah(role as never, idRt)) return "DITOLAK";
	return hitungPending(users, idRt ?? "");
}

describe("pending-count badge scoping", () => {
	const users = [
		{ status: "pending", idRt: "02" }, // klaim RT 02
		{ status: "pending", idRt: "03" }, // klaim RT 03
		{ status: "pending", idRt: null }, // belum klaim RT
		{ status: "aktif", idRt: "02" },
	];

	it("ketua RT 02 hanya melihat pendaftar klaim RT 02", () => {
		expect(hitungPending(users, "02")).toBe(1);
	});

	it("ketua RT 03 hanya melihat pendaftar klaim RT 03", () => {
		expect(hitungPending(users, "03")).toBe(1);
	});

	it("badge tidak muncul di RT lain untuk pendaftar tanpa klaim", () => {
		const takBerklaim = [{ status: "pending", idRt: null }];
		expect(hitungPending(takBerklaim, "02")).toBe(0);
		expect(hitungPending(takBerklaim, "03")).toBe(0);
	});

	it("pengelola (tanpa id_rt) melihat semua termasuk tak berklaim", () => {
		expect(hitungPending(users, "")).toBe(3);
	});

	it("hanya role yang boleh approve yang mendapat badge", () => {
		expect(bolehApprove("ketua")).toBe(true);
		expect(bolehApprove("sekretaris")).toBe(true);
		expect(bolehApprove("warga")).toBe(false);
	});

	it("pengurus tanpa id_rt ditolak, bukan menghitung semua RT", () => {
		expect(badgeUntuk("ketua", null, users)).toBe("DITOLAK");
		expect(badgeUntuk("sekretaris", null, users)).toBe("DITOLAK");
	});

	it("pengurus ber-id_rt tetap menghitung RT-nya saja", () => {
		expect(badgeUntuk("ketua", "02", users)).toBe(1);
	});

	it("pengelola aplikasi tetap melihat semuanya", () => {
		expect(badgeUntuk("superadmin", null, users)).toBe(3);
	});
});
