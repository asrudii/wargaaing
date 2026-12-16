"use client";

import { useEffect } from "react";
import { Galat } from "@/components/shared/state";

/**
 * Pagar galat tingkat akar — berlaku juga untuk halaman publik (beranda,
 * /dokumen-publik, /panduan) yang tidak ikut grup `(app)`.
 *
 * Lihat `(app)/error.tsx` untuk penjelasan akar masalahnya (kuota Google
 * Sheets → galat menyeberang batas RSC → "This page couldn't load").
 */
export default function GalatGlobal({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	useEffect(() => {
		console.error("Galat halaman (root):", error.digest ?? "", error.message);
	}, [error]);

	const kuota =
		error.name === "KuotaSheetsHabis" || /kuota/i.test(error.message);

	return (
		<div className="flex min-h-[70vh] items-center justify-center p-6">
			<div className="w-full max-w-md">
				<Galat
					judul={
						kuota ? "Data sedang tidak bisa dibaca." : "Halaman gagal dimuat."
					}
					pesan={
						kuota
							? "Batas baca data tercapai sebentar. Tunggu ±1 menit lalu coba lagi."
							: "Ini biasanya sementara. Tunggu beberapa detik, lalu coba lagi."
					}
					onCobaLagi={reset}
				/>
				{error.digest ? (
					<p className="mt-2 text-center text-muted-foreground/70 text-xs">
						Kode: <span className="font-mono">{error.digest}</span>
					</p>
				) : null}
			</div>
		</div>
	);
}
