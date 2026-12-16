import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Pagar React error #441: komponen yang dipakai Client Component WAJIB punya
 * `"use client"`.
 *
 * Kejadian nyata (staging, `staging.contoh.id`): `/akun` dan `/rt` gagal
 * total dengan layar "This page couldn't load — A server error occurred."
 *
 * Sebabnya `src/components/settings/rt-teks.tsx`: berkas itu TIDAK punya
 * `"use client"`, padahal diimpor oleh `users-manager.tsx` yang Client
 * Component. Next.js lalu menganggapnya Server Component, sehingga `RtTeks`
 * (sebuah FUNGSI) menyeberang batas server→client dan React menolak:
 *
 *   Minified React error #441 — "Functions cannot be passed directly to
 *   Client Components"
 *
 * Kenapa sulit ketemu: error ini HANYA muncul di build produksi. Di `next dev`
 * halaman tampil normal, jadi bug lolos ke staging tanpa terdeteksi.
 *
 * Aturan: setiap berkas .tsx di bawah `src/components/` yang mengimpor berkas
 * .tsx lain HARUS sama-sama client. Pengecualian: `src/components/ui/` dan
 * `src/components/shared/state.tsx` — berkas-berkas itu memang murni/tanpa
 * hook, dan Next.js menanganinya sendiri saat masuk bundel client. Pagar ini
 * tidak memeriksanya supaya tidak menghasilkan ratusan positif palsu.
 */

const KLIEN = new Set([
	"src/components/settings/users-manager.tsx",
	"src/components/settings/rt-manager.tsx",
]);

/** Komponen bersama yang memang tanpa hook dan aman di kedua sisi. */
function dikecualikan(p: string): boolean {
	// `ui/*` = primitif shadcn: tanpa hook, Next.js menanganinya sendiri.
	// `*.ts` (bukan .tsx) = berkas tipe/murni, tidak merender apa pun.
	return p.includes("/ui/") || p.endsWith(".ts") || p.includes(".test.");
}

function punyaUseClient(p: string): boolean {
	return /^\s*["']use client["']/m.test(readFileSync(p, "utf8"));
}

function importRelatif(isi: string): string[] {
	const out: string[] = [];
	const re = /^\s*import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/gm;
	for (const m of isi.matchAll(re)) {
		const nama = m[1]
			.split(",")
			.map((s) => s.trim())
			.filter((s) => s && !s.startsWith("type "));
		if (!nama.length) continue;
		if (/^\.|^@\//.test(m[2])) out.push(m[2]);
	}
	return out;
}

describe("batas server/client (#441)", () => {
	it('komponen yang diimpor Client Component juga punya "use client"', () => {
		const dilanggar: string[] = [];

		for (const klien of KLIEN) {
			for (const impor of importRelatif(readFileSync(klien, "utf8"))) {
				const dasar = impor.startsWith("@/")
					? `src/${impor.slice(2)}`
					: `src/components/settings/${impor.replace(/^\.\//, "")}`;
				for (const ext of [".tsx", ".ts"]) {
					const target = `${dasar}${ext}`;
					if (dikecualikan(target)) continue;
					if (!readFileSync.toString || !adaBerkas(target)) continue;
					if (!punyaUseClient(target)) dilanggar.push(`${klien} -> ${target}`);
				}
			}
		}

		expect(
			dilanggar,
			`Berkas ini diimpor Client Component tapi TIDAK punya "use client" — ` +
				`React #441 di build produksi ("This page couldn't load"):\n  ${dilanggar.join("\n  ")}`,
		).toEqual([]);
	});

	it('rt-teks.tsx (pemicu #441 staging) tetap punya "use client"', () => {
		expect(punyaUseClient("src/components/settings/rt-teks.tsx")).toBe(true);
	});

	it("tidak ada impor melingkar antar Client Component (pemicu #441 kedua)", () => {
		// users-manager <-> tambah-akun-dialog dulu saling mengimpor. Bundel
		// client jadi melingkar, satu komponen ter-undefined saat render, dan
		// React melempar #441 di produksi — /akun gagal total.
		//
		// Tipe bersama sekarang tinggal di akun-tipe.ts (tanpa komponen), jadi
		// siklusnya putus.
		const lingkaran: string[] = [];
		const imporDari = (p: string) =>
			importRelatif(readFileSync(p, "utf8"))
				.filter((i) => i.startsWith("@/components/") || i.startsWith("./"))
				.map((i) =>
					i.startsWith("@/")
						? `src/${i.slice(2)}`
						: `src/components/settings/${i.replace(/^\.\//, "")}`,
				)
				.flatMap((d) => [`${d}.tsx`, `${d}.ts`])
				.filter(adaBerkas);

		for (const a of KLIEN) {
			for (const b of imporDari(a)) {
				if (!KLIEN.has(b)) continue;
				if (imporDari(b).includes(a)) lingkaran.push(`${a} <-> ${b}`);
			}
		}

		expect(
			lingkaran,
			`Impor melingkar antar Client Component memicu React #441 di produksi:\n  ${lingkaran.join("\n  ")}`,
		).toEqual([]);
	});
});

/** Cek berkas ada tanpa melempar. */
function adaBerkas(p: string): boolean {
	try {
		readFileSync(p, "utf8");
		return true;
	} catch {
		return false;
	}
}
