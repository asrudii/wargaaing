"use client";

import { Coffee, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Tombol donasi (Saweria) — bagian yang dilihat warga.
 *
 * Konfigurasi donasi TIDAK dibaca di sini; nilainya datang lewat prop dari
 * komponen server. Alasannya: env dibaca saat runtime di server, sedangkan di
 * klien nilainya sudah dibekukan saat build.
 *
 * Buka di tab baru + `rel="noopener noreferrer"`: tautan pihak ketiga tidak
 * boleh bisa mengakses `window.opener` halaman kita.
 *
 * WARNA — sengaja di LUAR palet tema (Udi 2026-10-18: "buat tombolnya agak
 * mencolok"). Tema aplikasi ini hijau (--primary oklch(...156)), sementara
 * tombolnya dulu cuma tautan abu-abu kecil di kaki halaman: warga tidak pernah
 * menyadarinya ada. Sekarang ia pil AMBER (kopi) — satu-satunya elemen hangat
 * di halaman berpalet dingin, jadi menonjol tanpa perlu berteriak. Dua variasi
 * memakai gaya yang sama supaya tidak ada dua "tombol donasi" yang beda rupa.
 */
const WARNA =
	"rounded-full border-transparent bg-amber-500 font-medium text-white shadow-sm transition-colors hover:bg-amber-600 hover:shadow-md focus-visible:ring-2 focus-visible:ring-amber-300";
export function TombolDonasiKlien({
	tautan,
	username,
	variasi = "footer",
}: {
	tautan: string;
	username: string;
	variasi?: "footer" | "menu";
}) {
	// Udi 2026-10-20: "tulisan buttonnya bukan dukung @asruday tapi dukung
	// pembuat". Nama akun tidak lagi tampil sebagai teks tombol.
	const label = "Dukung pembuat";

	const isi = (
		<a
			href={tautan}
			target="_blank"
			rel="noopener noreferrer"
			title={`Donasi ke @${username} lewat Saweria`}
		>
			<Coffee className="size-3.5" aria-hidden />
			{label}
			<ExternalLink className="size-3 opacity-70" aria-hidden />
		</a>
	);

	// "menu" = di dalam kartu (Pengaturan), "footer" = di kaki halaman depan &
	// halaman publik. Ukurannya beda tipis; gayanya identik.
	// Tinggi dipangkas 19 Okt 2026 (Udi: "tombol donasi saweria nya agak kecilin
	// aja ya, kek nya terlalu gede"): h-10/h-9 + px-5/px-4 → h-8 + px-3, ikon
	// mengecil, teks jadi `text-xs`. Warnanya TIDAK diubah — amber-nya yang bikin
	// kelihatan, bukan ukurannya.
	if (variasi === "menu") {
		return (
			<Button asChild className={cn("h-8 gap-1.5 px-3 text-xs", WARNA)}>
				{isi}
			</Button>
		);
	}

	return (
		<Button asChild className={cn("h-8 gap-1.5 px-3.5 text-xs", WARNA)}>
			{isi}
		</Button>
	);
}
