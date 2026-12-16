"use client";

import { AlertTriangle, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Memuat, Peringatan } from "@/components/shared/state";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { SuratPaper } from "@/components/surat/surat-paper";
import { Button } from "@/components/ui/button";

type Row = Record<string, string>;

/**
 * Halaman cetak surat. Tiket dikirim lewat POST (bukan query GET) supaya nomor
 * tiket tidak bocor ke log akses / header Referer.
 */
export function CetakSurat({
	tiket,
	baseUrl,
}: {
	tiket: string;
	baseUrl: string;
}) {
	const [row, setRow] = useState<Row | null>(null);
	const [err, setErr] = useState("");
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		if (!tiket) {
			setErr("Nomor tiket tidak ada di tautan.");
			setLoading(false);
			return;
		}
		let alive = true;
		(async () => {
			try {
				const res = await fetch("/api/v1/surat/cetak", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ nomor_tiket: tiket }),
				});
				const body = await res.json();
				if (!alive) return;
				if (!res.ok) {
					setErr(body?.error?.message ?? "Gagal memuat surat.");
					return;
				}
				setRow(body.data as Row);
			} catch {
				if (alive) setErr("Tidak ada koneksi. Coba lagi.");
			} finally {
				if (alive) setLoading(false);
			}
		})();
		return () => {
			alive = false;
		};
	}, [tiket]);

	if (loading) {
		return (
			<div className="grid min-h-svh place-items-center">
				<Memuat label="Menyiapkan surat…" />
			</div>
		);
	}

	if (err || !row) {
		return (
			<div className="mx-auto max-w-md px-4 py-16 text-center">
				<AlertTriangle className="mx-auto size-10 text-amber-600" />
				<p className="mt-3 font-medium">Surat belum bisa dicetak</p>
				<p className="mt-1 text-muted-foreground text-sm">{err}</p>
				<div className="mt-5 flex flex-col gap-2">
					<Button asChild variant="outline" className="h-11">
						<Link href="/dashboard">Ke dashboard</Link>
					</Button>
					<TombolKembali
						href="/surat/saya"
						label="Kembali ke Surat Saya"
						className="mx-auto"
					/>
				</div>
			</div>
		);
	}

	return (
		<div className="bg-muted/40 py-6">
			{/* Bilah aksi: hilang saat dicetak (class no-print). */}
			<div className="no-print mx-auto mb-4 flex max-w-[21cm] flex-wrap items-center justify-between gap-3 px-4">
				<div className="text-sm">
					<p className="font-medium">{row.jenis_surat}</p>
					<p className="text-muted-foreground">Nomor {row.nomor_surat}</p>
				</div>
				<div className="flex items-center gap-2">
					<TombolKembali href="/surat/saya" label="Kembali" />
					<Button onClick={() => window.print()} className="h-11">
						<Printer className="size-4" /> Cetak Surat
					</Button>
				</div>
			</div>

			<div className="no-print mx-auto mb-4 max-w-[21cm] px-4">
				<Peringatan>
					Cetak surat ini, lalu{" "}
					<strong>minta tanda tangan dan cap Ketua RT</strong>. Tanpa tanda
					tangan basah, surat belum sah dan bisa ditolak kelurahan.
				</Peringatan>
			</div>

			<SuratPaper r={row} baseUrl={baseUrl} />
		</div>
	);
}
