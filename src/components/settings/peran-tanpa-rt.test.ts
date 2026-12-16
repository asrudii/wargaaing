import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Aturan: peran yang wilayahnya BUKAN satu RT tidak boleh diberi `id_rt`.
 *
 * Kenapa ini berkas test dan bukan sekadar catatan: aturan ini sudah tertulis di
 * `src/lib/auth/gate.ts` ("rw juga tidak digerbang: pengurus RW memang TIDAK
 * punya id_rt — RT-nya adalah semua RT") dan di PRD Role RW §4, tapi tetap
 * dilanggar oleh dialog Tambah Akun. Test ini mengunci dua sisi sekaligus —
 * UI dan server — supaya pelanggaran berikutnya ketahuan sebelum di-merge.
 *
 * Bukti nyata kenapa ini penting: akun `rw` + `id_rt` membuat `wilayahSesi()`
 * tidak lagi memperlakukannya sebagai pengawas RW, dan di deployment tertentu
 * `findTenant(id_rt)` melempar → halaman mati dengan React error #441
 * ("An error occurred in the Server Components render").
 */
describe("peran tanpa RT (rw & superadmin lintas-RT)", () => {
	const dialog = readFileSync(
		"src/components/settings/tambah-akun-dialog.tsx",
		"utf8",
	);
	const route = readFileSync("src/app/api/v1/users/route.ts", "utf8");

	it("dialog mendaftarkan rw dan superadmin sebagai peran tanpa RT", () => {
		expect(dialog).toContain("PERAN_TANPA_RT");
		const m = dialog.match(/const PERAN_TANPA_RT: Role\[\] = \[([^\]]+)\]/);
		expect(m, "PERAN_TANPA_RT tidak ditemukan").toBeTruthy();
		const isi = m?.[1] ?? "";
		expect(isi).toContain('"rw"');
		expect(isi).toContain('"superadmin"');
	});

	it("dialog tidak mengirim idRt untuk peran tanpa RT", () => {
		// Pengiriman RT harus dijaga `perluRt` — bukan `idRt` saja. Kalau syaratnya
		// kembali ke `...(idRt ? { idRt } : {})`, dropdown default (RT pertama)
		// akan terkirim diam-diam untuk peran `rw`.
		expect(dialog).toMatch(/perluRt && idRt \? \{ idRt \}/);
		expect(dialog).not.toMatch(/\.\.\.\(idRt \? \{ idRt \} : \{\}\)/);
	});

	it("dialog menyembunyikan pemilih RT saat peran tidak terikat RT", () => {
		expect(dialog).toMatch(/\{perluRt \? \(/);
	});

	it("server mengosongkan idRt untuk rw dan superadmin lintas-RT", () => {
		expect(route).toContain("peranTanpaRt");
		expect(route).toMatch(/role === "rw"/);
		expect(route).toMatch(/role === "superadmin" && !aktorIdRt/);
	});

	it("server tetap mengizinkan RT untuk peran yang terikat satu RT", () => {
		// Pagar di atas tidak boleh ikut mematikan RT untuk ketua/sekretaris/warga.
		expect(route).toMatch(/parsed\.data\.idRt \?\? aktorIdRt \?\? ""/);
	});
});
