import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Anti-pola React: menyet state LANGSUNG di badan render komponen.
 *
 * Ini penyebab error #441 di produksi ("An error occurred in the Server
 * Components render"). Gejala di layar: halaman tidak pernah selesai memuat,
 * bukan pesan error yang jelas — React menyembunyikan pesannya di build
 * produksi.
 *
 * Aturan: set state dari data server WAJIB lewat `useEffect`, atau dari event
 * handler (fungsi lain / arrow di dalam JSX).
 *
 * Cara memeriksanya: untuk setiap `setXxx(...)`, cari deklarasi fungsi
 * TERDEKAT yang membungkusnya:
 *
 *   - `function kirim()` / arrow di dalam JSX  → sah (jalan saat event)
 *   - `function KlaimForm()`                   → PELANGGARAN (badan render)
 *   - `useEffect(...)`                         → sah
 *
 * Yang membedakan pelanggaran bukan kedalaman kurung: `if (data) { setX() }`
 * juga bersarang, dan justru itulah bentuk pelanggarannya.
 */

const BERKAS = [
	"src/components/registrasi/klaim-form.tsx",
	"src/components/settings/branding-form.tsx",
	"src/components/settings/ai-settings-form.tsx",
];

/** Nama fungsi yang jadi BADAN RENDER — set-state di sini adalah pelanggaran. */
function namaKomponen(sumber: ts.SourceFile): Set<string> {
	const nama = new Set<string>();
	for (const stmt of sumber.statements) {
		// export function KlaimForm() {}
		if (ts.isFunctionDeclaration(stmt) && stmt.name) nama.add(stmt.name.text);
		if (ts.isVariableStatement(stmt)) {
			for (const d of stmt.declarationList.declarations) {
				if (
					ts.isIdentifier(d.name) &&
					d.initializer &&
					(ts.isArrowFunction(d.initializer) ||
						ts.isFunctionExpression(d.initializer))
				) {
					nama.add(d.name.text);
				}
			}
		}
		// export default function ...
		if (ts.isExportAssignment(stmt)) {
			// export default function() {} jarang dipakai; lewati
		}
	}
	return nama;
}

/** Nama fungsi terdekat yang membungkus node (atau penanda lain). */
function pembungkus(node: ts.Node): string {
	let n: ts.Node | undefined = node.parent;
	while (n) {
		if (ts.isFunctionDeclaration(n) && n.name) return n.name.text;
		if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
			// Arrow di dalam JSX = event handler, bukan badan komponen.
			let p: ts.Node | undefined = n.parent;
			while (p) {
				if (ts.isFunctionDeclaration(p) && p.name) {
					return `arrow di dalam ${p.name.text}`;
				}
				p = p.parent;
			}
			return "arrow anonim";
		}
		if (
			ts.isCallExpression(n) &&
			ts.isIdentifier(n.expression) &&
			n.expression.text === "useEffect"
		) {
			return "useEffect";
		}
		n = n.parent;
	}
	return "TIDAK ADA";
}

function pelanggaranDiBerkas(path: string): string[] {
	const sumber = ts.createSourceFile(
		path,
		readFileSync(path, "utf8"),
		ts.ScriptTarget.ESNext,
		true,
		ts.ScriptKind.TSX,
	);
	const komponen = namaKomponen(sumber);
	const pelanggar: string[] = [];

	function telusuri(node: ts.Node) {
		if (ts.isCallExpression(node)) {
			const e = node.expression;
			if (ts.isIdentifier(e) && /^set[A-Z]/.test(e.text)) {
				const asal = pembungkus(node);
				if (komponen.has(asal)) {
					const pos = sumber.getLineAndCharacterOfPosition(
						node.getStart(sumber),
					);
					pelanggar.push(
						`  baris ${pos.line + 1}: ${e.text}(...) di dalam badan render ${asal}`,
					);
				}
			}
		}
		ts.forEachChild(node, telusuri);
	}

	telusuri(sumber);
	return pelanggar;
}

describe("tidak ada set-state di badan render", () => {
	for (const berkas of BERKAS) {
		it(`${berkas}: set-state hanya di dalam useEffect / handler`, () => {
			const pelanggar = pelanggaranDiBerkas(berkas);
			expect(
				pelanggar,
				`Set-state di badan render (jadi error #441 di produksi):\n${pelanggar.join("\n")}`,
			).toEqual([]);
		});
	}
});
