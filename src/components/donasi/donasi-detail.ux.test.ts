import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * UX safety: tombol yang mengubah keadaan wajib punya konfirmasi + loading.
 *
 * Diambil dari keluhan Udi 2026-09-30: "anjing tutup donasi tidak ada
 * konfirmasi dulu, tidak ada loading juga". Menutup donasi MENGhentikan warga
 * berdonasi, jadi tombolnya tidak boleh langsung jalan.
 *
 * Dijaga di level sumber (bukan render) supaya tidak butuh mock react-query,
 * dan supaya regresinya kelihatan sebagai tes merah di CI.
 *
 * Lihat skill `ux-safety-basics` untuk aturannya.
 */
const SUMBER = readFileSync(
	join(process.cwd(), "src/components/donasi/donasi-detail.tsx"),
	"utf8",
);

/** Buang komentar dulu — komentar sering menyebut nama hal yang dilarang. */
const KODE = SUMBER.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("donasi-detail: tombol tutup/buka donasi", () => {
	it("tombol TIDAK langsung memanggil toggleStatus — harus lewat konfirmasi", () => {
		// onClick={toggleStatus} = klik langsung eksekusi, tanpa tanya.
		expect(KODE).not.toMatch(/onClick=\{toggleStatus\}/);
		expect(KODE).toMatch(/onClick=\{\(\) => setKonfirmasiStatus\(true\)\}/);
	});

	it("ada AlertDialog konfirmasi yang menyebut akibatnya ke user", () => {
		expect(KODE).toContain("<AlertDialog");
		expect(KODE).toMatch(/Tutup donasi .*\?/);
		// menyebut konsekuensi nyata, bukan cuma "Yakin?"
		expect(KODE).toMatch(/Warga tidak bisa lagi berdonasi/);
	});

	it("tombol dan aksi konfirmasi mati selama permintaan berjalan", () => {
		// paling sedikit 2: tombol utama + AlertDialogAction
		const jumlah = (KODE.match(/disabled=\{ubah\.isPending\}/g) ?? []).length;
		expect(jumlah).toBeGreaterThanOrEqual(2);
	});

	it("ada indikator spinner dan label sedang-berjalan", () => {
		expect(KODE).toContain("animate-spin");
		expect(KODE).toMatch(/Menutup…|Membuka…/);
	});

	it("dialog tidak menutup sendiri sebelum server menjawab", () => {
		// tanpa e.preventDefault(), dialog tutup lalu error tak terlihat user
		expect(KODE).toContain("e.preventDefault()");
	});

	it("pakai TombolKembali bersama, bukan ArrowLeft yang bikin sendiri", () => {
		expect(KODE).toContain("<TombolKembali");
		expect(KODE).not.toContain("ArrowLeft");
	});
});
