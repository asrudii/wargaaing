"use client";

import { DokumenUnduh } from "@/components/dokumen/dokumen-unduh";

/**
 * Isi `/dokumen-publik`.
 *
 * KEPUTUSAN Udi 2026-09-28 — "itu dokumen shared dokumen. semua pengurus boleh
 * manage. upload delete edit. termasuk ketua RW/RT. jadi tidak usah ada filter
 * per RT":
 *
 * Dokumen TIDAK lagi dipisah per RT, jadi halaman ini juga tidak boleh
 * menyuruh tamu memilih RT. Dulu ada `PemilihRtPublik` di sini yang menampilkan
 * "Pilih RT untuk melihat dokumen publiknya:" — itu satu-satunya sisa filter
 * per RT di jalur publik, dan sekarang dibuang seluruhnya.
 *
 * Halaman tetap menerima `?rt=` lewat `rtAwal` demi tautan lama yang mungkin
 * masih tersebar, tapi nilainya tidak lagi menentukan dokumen apa yang tampil:
 * `DokumenUnduh` menarik seluruh dokumen publik dari server tanpa parameter RT.
 */
export function DokumenPublikIsi({ rtAwal }: { rtAwal: string | null }) {
	// `rtAwal` sengaja tidak dipakai untuk menyaring; dibiarkan ada agar
	// pemanggil (page.tsx) yang masih membaca `?rt=` tidak perlu diubah dan
	// tautan lama tetap tidak error.
	void rtAwal;
	return <DokumenUnduh hanyaPublik />;
}
