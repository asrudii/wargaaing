import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Kuota penuh: panel + tombol Unggah nonaktif HARUS benar-benar bisa tampil.
 *
 * Dulu `penuh` dihitung dari `useRt()`, yang mengembalikan snapshot modul
 * `_rtCache` (client.ts) — nilainya "" sampai `getSelectedRt()` atau bus RT
 * mengisinya, dan tak satu pun berjalan di /dokumen/kelola. Jadi ekspresinya
 * SELALU false: panelnya mati untuk semua orang, termasuk pengurus RT yang
 * benar-benar 200/200 (repro reviewer: fded6e3 panel=true → 271eb31
 * panel=false, input sama).
 *
 * Lalu `agregat` sempat jadi prop: kuota tidak dihitung di mode "Semua RT"
 * karena angkanya gabungan lintas RT. Sejak filter per RT dibuang (keputusan
 * Udi 2026-09-28) TIDAK ADA lagi mode agregat — kuota selalu dihitung atas
 * kumpulan shared, jadi kontraknya jauh lebih sederhana: penuh → panel tampil
 * + Unggah nonaktif, berlaku sama untuk semua pengurus.
 */
const KUOTA_PENUH = {
	dokumen: [],
	kuota: { jumlah: 200, bytes: 1024, maksJumlah: 200 },
};

vi.mock("@/lib/queries/dokumen", () => ({
	useDokumenList: () => ({
		data: KUOTA_PENUH,
		isLoading: false,
		isError: false,
		error: null,
		refetch: () => {},
	}),
	useDokumenNonaktifkan: () => ({
		mutateAsync: async () => {},
		isPending: false,
	}),
	useDokumenUnggah: () => ({ mutateAsync: async () => {}, isPending: false }),
}));

const { DokumenDirectory } = await import(
	"@/components/dokumen/dokumen-directory"
);

const render = () =>
	renderToStaticMarkup(createElement(DokumenDirectory));

describe("kuota dokumen penuh", () => {
	// Atribut `disabled=""` (bukan `/disabled/` — kelas Tailwind tiap tombol
	// memuat `disabled:pointer-events-none`, jadi regex longgar selalu cocok).
	const adaTombolNonaktif = (html: string) => html.includes('disabled=""');

	it("kuota penuh → panel 'Kuota dokumen penuh' tampil dan Unggah nonaktif", () => {
		const html = render();
		expect(html).toContain("Kuota dokumen penuh");
		expect(adaTombolNonaktif(html)).toBe(true);
	});
});
