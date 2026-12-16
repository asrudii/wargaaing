"use client";

import { Download, Printer, Trash2 } from "lucide-react";
import { useCetakDokumen } from "@/components/dokumen/use-cetak-dokumen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DokumenRow } from "@/lib/queries/dokumen";
import { ukuranBerkas } from "@/lib/utils";

/** Label kategori — nilai di sheet tetap kode, yang dibaca pengurus kata. */
const KATEGORI: Record<string, string> = {
	formulir: "Formulir",
	pengumuman: "Pengumuman",
	surat: "Surat",
	lainnya: "Lainnya",
};

function tanggal(iso: string): string {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleDateString("id-ID", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

/**
 * Satu kartu dokumen di halaman kelola.
 *
 * Unduhan lewat route ber-guard (`/api/v1/dokumen/[id]/unduh`), BUKAN link
 * penyimpanan: objeknya privat, dan berkasnya dikirim sebagai `attachment`
 * supaya PDF berisi JS tak pernah dirender di origin aplikasi ini.
 */
export function DokumenCard({
	d,
	onNonaktifkan,
}: {
	d: DokumenRow;
	onNonaktifkan: (d: DokumenRow) => void;
}) {
	const { cetak, mencetak } = useCetakDokumen();
	// Tanpa `?rt=`: dokumen SHARED lintas RT (keputusan Udi 2026-09-28).
	// Semua pengurus — termasuk ketua RW/RT — mengelola kumpulan yang sama,
	// jadi tidak ada RT yang perlu ditempelkan ke tautan unduh.
	const url = `/api/v1/dokumen/${encodeURIComponent(d.idDokumen)}/unduh`;

	return (
		<div className="rounded-xl border bg-card p-3.5">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 flex-1 space-y-1">
					<p className="truncate font-medium leading-snug">{d.judul}</p>
					{d.deskripsi ? (
						<p className="line-clamp-2 text-muted-foreground text-xs">
							{d.deskripsi}
						</p>
					) : null}
					<p className="truncate text-muted-foreground text-xs">
						{d.namaFile} · {ukuranBerkas(d.ukuranBytes)}
					</p>
					<div className="flex flex-wrap items-center gap-1.5 pt-0.5">
						<Badge variant="secondary">
							{KATEGORI[d.kategori] ?? d.kategori}
						</Badge>
						<Badge
							variant="secondary"
							className={
								d.visibilitas === "publik"
									? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
									: d.visibilitas === "warga"
										? "bg-sky-500/10 text-sky-700 dark:text-sky-400"
										: "bg-muted text-muted-foreground"
							}
						>
							{/* WAJIB tiga cabang. Dulu hanya `warga` atau else, jadi
							    dokumen `publik` tampil "Pengurus saja" — Udi memilih
							    Publik saat mengunggah lalu melihat list-nya bilang
							    "Pengurus saja" (2026-09-28) dan wajar bingung. */}
							{d.visibilitas === "publik"
								? "Bisa diunduh siapa saja"
								: d.visibilitas === "warga"
									? "Bisa diunduh warga"
									: "Pengurus saja"}
						</Badge>
						<span className="text-muted-foreground text-xs tabular-nums">
							{tanggal(d.diunggahPada)}
						</span>
						{d.jumlahUnduhan > 0 ? (
							<span className="text-muted-foreground text-xs tabular-nums">
								· {d.jumlahUnduhan}× diunduh
							</span>
						) : null}
					</div>
				</div>
			</div>

			<div className="mt-3 grid grid-cols-3 gap-2">
				<Button asChild variant="outline" className="h-10">
					<a href={url}>
						<Download className="size-4" /> Unduh
					</a>
				</Button>
				{/* Cetak lewat jalur unduh yang sama (ber-guard), bukan URL
				    penyimpanan — lihat `DokumenUnduh` untuk alasannya. */}
				<Button
					variant="outline"
					className="h-10"
					onClick={() => cetak(d.idDokumen, d.judul)}
					disabled={mencetak === d.idDokumen}
				>
					<Printer className="size-4" /> Cetak
				</Button>
				<Button
					variant="outline"
					className="h-10"
					onClick={() => onNonaktifkan(d)}
				>
					<Trash2 className="size-4" /> Nonaktifkan
				</Button>
			</div>
		</div>
	);
}
