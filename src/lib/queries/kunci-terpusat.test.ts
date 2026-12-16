import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/lib/queries");

/**
 * Bug yang dikunci tes ini
 * -----------------------
 * Dulu setiap berkas di `src/lib/queries/` menulis `queryKey` sendiri.
 * Akibatnya TENANT (RT) sering LUPA dimasukkan ke kunci, sehingga cache
 * dibagi antar-tenant: ganti akun Ketua RT -> Ketua RW tanpa reload penuh
 * masih menampilkan data akun lama. Yang pernah lupa:
 *
 *   warga.ts        ["warga","list"]          (useWargaDetail)
 *   dokumen.ts      ["dokumen"]
 *   verifikasi.ts   (invalidasi tanpa RT)
 *   kas.ts          ["kas-publik"] / ["kas-rw"]
 *   donasi.ts       ["donasi","saya"]
 *
 * Tes ini menjaga supaya kunci ber-tenant TIDAK PERNAH lagi ditulis manual
 * di berkas query. Semua WAJIB lewat `qk.*` dari `./keys`.
 */

const KECUALI = new Set(["keys.ts"]);

/** Kunci yang memang lintas-tenant — sengaja TIDAK menerima rt. */
const GLOBAL = new Set([
	"kasPublik",
	"registrasiKlaim",
	"registrasiPending",
	"branding",
	"tenantPublik",
	"users", // daftar pengguna sistem, bukan per-RT
]);

function berkasQuery(): string[] {
	return readdirSync(DIR).filter(
		(f) => f.endsWith(".ts") && !f.includes(".test.") && !KECUALI.has(f),
	);
}

/** Buang komentar supaya komentar/nama variabel tidak dianggap kode. */
function kode(src: string): string {
	return src
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/\/\/[^\n]*/g, "")
		.replace(/`(?:\\.|[^`\\])*`/g, '""');
}

describe("kunci cache terpusat", () => {
	it("tidak ada berkas query yang menulis kunci ber-tenant manual", () => {
		const pelanggar: string[] = [];
		for (const f of berkasQuery()) {
			const src = kode(readFileSync(join(DIR, f), "utf8"));
			for (const m of src.matchAll(/queryKey:\s*\[\s*"([^"]+)"/g)) {
				if (!GLOBAL.has(m[1])) pelanggar.push(`${f}: ["${m[1]}", ...]`);
			}
		}
		expect(pelanggar).toEqual([]);
	});

	it("semua berkas query yang punya useQuery memakai qk.* dari ./keys", () => {
		const pelanggar: string[] = [];
		for (const f of berkasQuery()) {
			const src = readFileSync(join(DIR, f), "utf8");
			if (!/useQuery\(/.test(src)) continue; // hanya mutasi
			if (!/from "\.\/keys"/.test(src)) pelanggar.push(f);
		}
		expect(pelanggar).toEqual([]);
	});

	it("setiap kunci per-tenant menerima rt sebagai argumen", () => {
		const keys = kode(readFileSync(join(DIR, "keys.ts"), "utf8"));
		const salah: string[] = [];
		for (const m of keys.matchAll(/^\s*(\w+):\s*\(([^)]*)\)\s*=>/gm)) {
			const [, nama, args] = m;
			if (GLOBAL.has(nama)) {
				if (/\brt\b/.test(args)) salah.push(`${nama}: GLOBAL tapi minta rt`);
				continue;
			}
			if (!/\brt\b/.test(args)) salah.push(`${nama}: tidak menerima rt`);
		}
		expect(salah).toEqual([]);
	});

	it("state RT tidak lagi hidup sebagai variabel modul di api/client.ts", () => {
		const src = readFileSync(
			join(process.cwd(), "src/lib/api/client.ts"),
			"utf8",
		);
		expect(src).not.toMatch(/\blet\s+_?rt\w*\s*[:=]/); // let rtCache = ...
		expect(src).not.toContain("const rtSubs");
	});

	it("store RT disimpan bersama akun (anti bocor antar-akun)", () => {
		const src = readFileSync(
			join(process.cwd(), "src/lib/tenant/rt-store.ts"),
			"utf8",
		);
		expect(src).toContain("akun");
		expect(src).toContain("sinkronAkun");
		expect(src).toMatch(/reset\s*:/);
	});

	it("transisi setelah masuk memuat ulang dokumen penuh, bukan navigasi lunak", () => {
		// Sumber identitas akun di KLIEN tidak ada — sesinya server-side
		// (`auth()`), dan `SessionProvider` next-auth tidak pernah dipasang.
		// Karena itu "bersihkan cache saat identitas berganti" tidak mungkin
		// dikerjakan dari dalam komponen (percobaan `PembersihSesi` selalu
		// melihat akun `""` sehingga `qc.clear()` tidak pernah jalan).
		//
		// Satu-satunya titik andal adalah TRANSISI SESI: ia wajib membuang
		// seluruh memori tab. Ini pernah salah dan lolos 10 hari, jadi dipagari
		// dua-duanya — perilakunya di `src/lib/auth/transisi-masuk.test.ts`,
		// dan pemakaiannya di form di sini.
		const form = readFileSync(
			join(process.cwd(), "src/components/registrasi/masuk-form.tsx"),
			"utf8",
		);
		expect(form).toContain("masukKeDasbor(");
		// Navigasi lunak MUSTAHIL tanpa hook router, jadi tidak adanya
		// `useRouter` sudah cukup — dan tidak ikut kena teks komentar yang
		// (sengaja) menyebut `router.replace()` sebagai contoh yang DILARANG.
		expect(form).not.toMatch(/useRouter/);
	});
});
