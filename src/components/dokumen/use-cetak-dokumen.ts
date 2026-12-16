"use client";

import { useCallback, useState } from "react";

/**
 * Cetak berkas dokumen lewat jalur unduh yang BER-GUARD.
 *
 * Kenapa tidak cukup `window.open(urlUnduh)`:
 * route unduh sengaja mengirim `content-disposition: attachment` supaya PDF
 * berisi JS tidak pernah dirender di origin aplikasi ini (§11). Karena itu
 * peramban akan MENGUNDUH berkasnya, bukan menampilkannya — dan `print()`
 * pada tab kosong tidak ada gunanya.
 *
 * Jadi: ambil isinya sebagai blob di origin yang sama, bikin object URL, buka
 * di tab baru, lalu panggil `print()`. Objek privat tetap tidak pernah
 * disajikan lewat URL penyimpanan langsung, dan pemeriksaan izin tetap di
 * server — hook ini tidak melonggarkan apa pun.
 *
 * Dipakai bersama oleh `DokumenUnduh` (warga) dan `DokumenCard` (pengurus),
 * supaya perilakunya satu: kalau salah, salah di dua tempat sekaligus dan
 * kelihatan — bukan menyimpang diam-diam di salah satu.
 */
export function useCetakDokumen() {
	const [mencetak, setMencetak] = useState<string | null>(null);
	const [galat, setGalat] = useState("");

	const cetak = useCallback(
		async (idDokumen: string, judul: string) => {
			setGalat("");
			setMencetak(idDokumen);
			// Dibuka SEBELUM await: peramban memblokir window.open yang tidak
			// berada di rantai kepercayaan klik pengguna, dan `await` memutus
			// rantai itu.
			const tabBaru = window.open("", "_blank");
			try {
				// Tanpa `?rt=`: dokumen SHARED lintas RT (keputusan Udi
				// 2026-09-28), jadi route unduh mencari dokumennya sendiri
				// dan hanya memeriksa visibilitas.
				const res = await fetch(
					`/api/v1/dokumen/${encodeURIComponent(idDokumen)}/unduh`,
				);
				if (!res.ok) throw new Error("gagal");
				const blob = await res.blob();
				const url = URL.createObjectURL(blob);

				if (!tabBaru) {
					URL.revokeObjectURL(url);
					setGalat(
						"Peramban memblokir tab baru. Izinkan pop-up, lalu coba lagi.",
					);
					return;
				}

				tabBaru.location.href = url;
				// Beri waktu peramban memuat PDF/gambar sebelum dialog cetak.
				tabBaru.addEventListener("load", () => tabBaru.print(), { once: true });
				setTimeout(() => {
					try {
						tabBaru.print();
					} catch {
						// Sudah dicetak lewat listener `load`, atau peramban
						// menolak mencetak tab yang belum siap. Diamkan: ini
						// jalur cadangan, bukan jalur utama.
					}
					// Jangan cabut terlalu cepat — tab yang baru dibuka akan
					// kehilangan isinya.
					setTimeout(() => URL.revokeObjectURL(url), 60_000);
				}, 800);
			} catch {
				tabBaru?.close();
				setGalat(`"${judul}" gagal disiapkan untuk dicetak. Coba lagi.`);
			} finally {
				setMencetak(null);
			}
		},
		[],
	);

	return { cetak, mencetak, galat, bersihkanGalat: () => setGalat("") };
}
