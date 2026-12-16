"use client";

import { useEffect } from "react";
import { Galat } from "@/components/shared/state";

/**
 * Pagar galat untuk seluruh halaman di dalam `(app)`.
 *
 * KENAPA ADA (Udi 2026-09-28 — "suka tiba-tiba 'This page couldn't load'"):
 *
 * Tanpa berkas ini, galat apa pun yang dilempar Server Component tampil sebagai
 * layar bawaan Next yang dingin — "A server error occurred. Reload to try
 * again." — tanpa konteks dan tanpa jalan keluar selain reload berulang.
 *
 * Penyebab tersering BUKAN bug kode: kuota baca Google Sheets (60 read/menit/
 * user) habis saat pengurus mengobrak-abrik menu. Server melempar galat Google
 * yang penuh FUNGSI, dan saat galat itu menyeberang batas RSC server→client
 * Next gagal menyerialkannya sehingga browser melaporkannya sebagai React #441
 * ("Functions cannot be passed directly to Client Components") — pesan yang
 * menyesatkan, karena akarnya kuota, bukan prop.
 *
 * Yang bisa dilakukan pengguna: coba lagi setelah beberapa detik (kuota Sheets
 * pulih dalam ~1 menit). Itulah tombol di bawah.
 */
export default function GalatApp({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	useEffect(() => {
		// Biarkan terlihat di konsol: digest berguna saat menelusuri log server.
		console.error("Galat halaman (app):", error.digest ?? "", error.message);
	}, [error]);

	const kuota =
		error.name === "KuotaSheetsHabis" || /kuota/i.test(error.message);

	return (
		<div className="flex min-h-[60vh] items-center justify-center p-6">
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
