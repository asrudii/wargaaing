import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const Q = readFileSync(
	join(process.cwd(), "src/lib/queries/registrasi.ts"),
	"utf8",
).replaceAll("\r\n", "\n");
const ROUTE = readFileSync(
	join(process.cwd(), "src/app/api/v1/registrasi/route.ts"),
	"utf8",
);

/**
 * Pagar untuk bug "harus di-refresh dulu" (Udi 2026-10-20, /pendaftar):
 *
 *   "jika ada warga baru terus di setujui, data tidak hilang, terus di refresh
 *    baru hilang, tapi di refresh lagi ada lagi datanya, terus badge nya juga
 *    masih ada"
 *
 * TIGA cacat. Yang pertama adalah akar masalahnya — dua lainnya hanya membuat
 * gejalanya makin sulit dibaca:
 *
 *  1. **`invalidateQueries` menimpa `setQueryData`.** Balasan PATCH sudah berisi
 *     antrean final hasil tulis (bypass cache). Tapi `invalidateQueries` pada
 *     query yang sedang tampil langsung memicu refetch GET, dan GET itu membaca
 *     snapshot server ber-TTL 60 s yang tinggal di instance Vercel lain. Jadi
 *     data benar ditulis, lalu segera ditimpa data basi: baris yang sudah
 *     disetujui muncul lagi, hilang setelah TTL, muncul lagi kalau mendarat di
 *     instance lain — persis pola muncul-hilang-muncul yang dilaporkan.
 *  2. Antrean ditulis ke kunci LITERAL `["registrasi","pending"]`, padahal
 *     pembacanya `qk.registrasiPending()`. Tidak terlihat sampai `keys.ts`
 *     berubah bentuk.
 *  3. Badge memakai kunci TERPISAH `["users","pending-count"]`; `["users"]`
 *     bukan awalan utuhnya, jadi hitungan lonceng tidak ikut turun.
 *
 * Diperiksa dari sumber (bukan render hook) mengikuti konvensi repo ini —
 * `kunci-terpusat.test.ts` melakukan hal yang sama, dan `@testing-library/react`
 * memang tidak terpasang.
 */
describe("usePutusRegistrasi — antrean langsung bersih setelah memutuskan", () => {
	it("TIDAK memicu refetch yang bisa menimpa data segar dari balasan PATCH", () => {
		// Akar bug: invalidate pada query aktif = refetch segera. Yang diperiksa
		// HANYA badan `usePutusRegistrasi`; hook lain di berkas ini (mis.
		// `useSimpanKlaim`) memang berhak memakai invalidate.
		const mulai = Q.indexOf("export function usePutusRegistrasi");
		expect(mulai).toBeGreaterThan(-1);
		// Batas akhir: penutup hook ini — `\n	});\n}\n`, bukan `\n}` pertama
		// (itu penutup `mutationFn` di tengah blok).
		const badan = Q.slice(mulai);
		const akhir = badan.indexOf("\n	});\n}\n");
		expect(akhir).toBeGreaterThan(-1);
		const blok = badan.slice(0, akhir);

		expect(blok).toContain("setQueryData");
		// Komentar dibuang dulu: penjelasan "kenapa tidak memakai invalidate"
		// akan ikut tertangkap kalau hanya mencari teks mentah.
		const kode = blok
			.split("\n")
			.filter((b) => !b.trim().startsWith("//"))
			.join("\n");
		expect(kode).not.toContain("invalidateQueries");
	});

	it("menulis antrean lewat qk.registrasiPending(), bukan kunci literal", () => {
		expect(Q).toContain("qk.registrasiPending()");
		expect(Q).not.toMatch(/setQueryData<RegistrasiPending\[\]>\(\s*\[/);
	});

	it("ikut menyetel badge pending-count dari panjang antrean", () => {
		expect(Q).toContain('["users", "pending-count"]');
		expect(Q).toContain("count: res.antrean.length");
	});

	it("GET antrean membaca data segar, bukan snapshot 60 detik", () => {
		// Tanpa ini, membuka ulang halaman masih bisa menyajikan pendaftar yang
		// sudah disetujui dari instance lain.
		expect(ROUTE).toContain("listRegistrasiPendingSegar(");
		expect(ROUTE).not.toContain("await listRegistrasiPending(");
	});
});
