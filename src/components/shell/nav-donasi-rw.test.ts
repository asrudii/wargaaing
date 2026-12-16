import { describe, expect, it } from "vitest";
import { sections } from "@/components/shell/nav-items";

/**
 * Menu pengurus RW: DONASI RW ADA, donasi RT TIDAK.
 *
 * Riwayat: 30 Sep 2026 Udi minta RW bisa kelola donasi (entri /donasi dipasang
 * di grup Wilayah RW), 1 Okt dibatalkan — "rw ngga bisa manage donasi tiap RT
 * bro itu privasi per rt". 1 Okt (lanjutan) Udi menegaskan arah sebaliknya:
 * "kan aku bilang harus punya donasi sendiri" + memilih cakupan "publik".
 *
 * Jadi entri /donasi tetap ada di menu RW, tapi yang disajikan halaman itu
 * untuk peran `rw` adalah tab GLOBAL milik RW-nya sendiri (`id_rt` = `rw:<kode>`),
 * bukan kegiatan RT mana pun. /donasi-warga tetap tak ada: RW bukan warga.
 */
// sections(pengurus, superadmin, bisaApprove, rtName, kelolaAkun, rw)
const MENU_RW = sections(false, false, false, "", false, true);

const semuaHref = (): string[] =>
	MENU_RW.flatMap((grup) => grup.items).map((it) => it.href);

describe("nav pengurus RW — donasi milik RW sendiri", () => {
	it("punya entri Donasi RW di /donasi", () => {
		const href = semuaHref();
		expect(href).toContain("/donasi");
		const item = MENU_RW.flatMap((g) => g.items).find(
			(it) => it.href === "/donasi",
		);
		expect(item?.label).toBe("Donasi RW");
	});

	it("bukan jalur warga: /donasi-warga tetap tak ada", () => {
		expect(semuaHref()).not.toContain("/donasi-warga");
	});

	it("menu lain tetap ada (wilayah & kas RW tak ikut kena)", () => {
		const href = semuaHref();
		expect(href).toContain("/kas-rw");
		expect(href.length).toBeGreaterThan(2);
	});
});
