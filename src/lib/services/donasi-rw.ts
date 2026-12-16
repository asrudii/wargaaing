import type {
	DonasiCreateInput,
	DonasiUpdateInput,
	KontribusiCreateInput,
} from "@/lib/schemas/donasi";
import { getAllOpsional } from "@/lib/sheets/repo";
import { runWithRegistry } from "@/lib/tenant/registry";
import { listDonasi, TAB_DONASI, TAB_KONTRIBUSI } from "./donasi";
import {
	aksiKontribusi,
	buatDonasi,
	catatKontribusi,
	getDonasi,
	listKontribusi,
	ubahDonasi,
	ubahStatusDonasi,
} from "./donasi-tulis";

/**
 * Donasi tingkat RW (keputusan Udi 2026-10-01: "harus punya donasi sendiri").
 *
 * Tempat simpan: tab GLOBAL `donasi` / `donasi_kontribusi` di sheet registry
 * (pola `dokumen.ts`), bukan sheet RT — karena akun RW tidak punya `id_rt`.
 * Kunci pemilik tetap `id_rt`, isinya penanda `rw:<kode wilayah dari env
 * NEXT_PUBLIC_RW>` (`penandaRw`). Akibatnya:
 *   - pencarian/penguncian baris memakai jalur kode yang SUDAH teruji (fungsi
 *     di `donasi-tulis.ts` menyaring dengan `row.id_rt !== idRt`);
 *   - donasi RW tak pernah muncul di daftar RT (tab berbeda), dan sebaliknya:
 *     privasi per pemilik, bukan cakupan wilayah.
 *
 * `kode` selalu parameter WAJIB dari pemanggil (route membacanya dari sesi) —
 * modul ini tidak menyentuh env sendiri, supaya bisa diuji tanpa env.
 */

/** Kunci pemilik baris donasi RW. */
export function penandaRw(kode: string): string {
	return `rw:${kode}`;
}

export async function daftarDonasiRw(kode: string) {
	if (!kode) return [];
	return runWithRegistry(() => listDonasi(penandaRw(kode)));
}

/** Satu kegiatan RW; `null` kalau bukan milik RW ini (404, bukan 403). */
export async function ambilDonasiRw(id: string, kode: string) {
	if (!kode) return null;
	return runWithRegistry(() => getDonasi(id, penandaRw(kode)));
}

/**
 * Kegiatan RW mana pun, TANPA tahu kodenya — dipakai jalur warga: warga tak
 * punya wilayah RW di sesinya, jadi satu-satunya penanda adalah barisnya
 * sendiri di tab global (`id_rt` berawalan `rw:`).
 */
export async function ambilDonasiRwMana(id: string) {
	return runWithRegistry(async () => {
		const daftar = await listDonasi();
		return (
			daftar.find(
				(d) => d.row.id_donasi === id && d.row.id_rt.startsWith("rw:"),
			) ?? null
		);
	});
}

export async function buatDonasiRw(
	input: DonasiCreateInput,
	oleh: string,
	kode: string,
) {
	if (!kode) throw new Error("RW_TAK_TERDEFINISI");
	return runWithRegistry(() => buatDonasi(input, penandaRw(kode), oleh));
}

export async function ubahDonasiRw(
	id: string,
	patch: DonasiUpdateInput,
	kode: string,
) {
	if (!kode) throw new Error("RW_TAK_TERDEFINISI");
	return runWithRegistry(() => ubahDonasi(id, patch, penandaRw(kode)));
}

export async function ubahStatusDonasiRw(
	id: string,
	status: "DIBUKA" | "DITUTUP",
	kode: string,
) {
	if (!kode) throw new Error("RW_TAK_TERDEFINISI");
	return runWithRegistry(() => ubahStatusDonasi(id, status, penandaRw(kode)));
}

export async function daftarKontribusiRw(idDonasi: string, kode: string) {
	if (!kode) return [];
	return runWithRegistry(() => listKontribusi(idDonasi, penandaRw(kode)));
}

/**
 * Satu baris kontribusi RW mana pun, TANPA tahu kodenya. Dipakai jalur RW untuk
 * MEMBUKTIKAN kepemilikan sebelum menulis: kontribusi tidak menyimpan kode
 * wilayah, jadi kepemilikannya dilacak lewat `id_donasi` → `id_rt` donasinya.
 *
 * Sengaja membaca lewat `listKontribusi` (yang memvalidasi `id_rt` donasi) lalu
 * mencocokkan `id_rt` hasilnya — bukan `getAllOpsional` langsung — supaya jalur
 * baca ini memakai aturan tenant yang sama dengan semua jalur donasi lain.
 */
export async function ambilKontribusiRwMana(idKontribusi: string) {
	return runWithRegistry(async () => {
		const kontribusi = await getAllOpsional(TAB_KONTRIBUSI);
		const row = kontribusi.find((k) => k.id_kontribusi === idKontribusi);
		if (!row) return null;
		const donasi = (await getAllOpsional(TAB_DONASI)).find(
			(d) => d.id_donasi === row.id_donasi,
		);
		if (!donasi || !donasi.id_rt.startsWith("rw:")) return null;
		return { row: { ...row, id_rt: donasi.id_rt } };
	});
}

export async function catatKontribusiRw(
	idDonasi: string,
	input: KontribusiCreateInput,
	pemberi: string,
	kode: string,
) {
	if (!kode) throw new Error("RW_TAK_TERDEFINISI");
	return runWithRegistry(() => catatKontribusi(idDonasi, input, pemberi));
}

export async function aksiKontribusiRw(
	id: string,
	aksi: Parameters<typeof aksiKontribusi>[1],
	oleh: string,
	kode: string,
) {
	if (!kode) throw new Error("RW_TAK_TERDEFINISI");
	return runWithRegistry(() => aksiKontribusi(id, aksi, oleh));
}
