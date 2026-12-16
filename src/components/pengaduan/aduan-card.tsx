"use client";

import { ChevronDown, Phone } from "lucide-react";
import { useState } from "react";
import {
	StatusBadge,
	UrgensiBadge,
	umurHari,
} from "@/components/pengaduan/badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AduanRow } from "@/lib/queries/pengaduan";

/**
 * Satu aduan sebagai kartu. Dipakai di HP dan desktop: isi aduan itu paragraf
 * bebas, jadi tabel akan memotongnya — kartu yang bisa dibuka lebih jujur.
 */
export function AduanCard({
	r,
	onAksi,
}: {
	r: AduanRow;
	onAksi: (aksi: "DIPROSES" | "SELESAI" | "DITOLAK") => void;
}) {
	const [open, setOpen] = useState(false);
	const umur = umurHari(r.dibuat_pada);
	const terbuka = r.status_aduan === "BARU" || r.status_aduan === "DIPROSES";
	// Aduan terbuka >3 hari ditandai: antrean tanpa penanda umur bikin aduan
	// lama tenggelam, dan itu justru keluhan yang mau diselesaikan fitur ini.
	const menua = terbuka && umur !== null && umur >= 3;

	return (
		<Card className="gap-0 p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<div className="flex flex-wrap items-center gap-1.5">
						<StatusBadge status={r.status_aduan} />
						<UrgensiBadge urgensi={r.urgensi} />
						{menua ? (
							<span className="text-amber-600 text-xs dark:text-amber-400">
								{umur} hari belum tuntas
							</span>
						) : null}
					</div>
					<p className="font-medium text-sm leading-snug">{r.kategori}</p>
					<p className="truncate text-muted-foreground text-xs">{r.lokasi}</p>
				</div>
				<span className="shrink-0 font-mono text-[11px] text-muted-foreground">
					{r.nomor_tiket}
				</span>
			</div>

			<p
				className={`mt-3 text-sm leading-relaxed ${open ? "" : "line-clamp-2"}`}
			>
				{r.isi_aduan}
			</p>

			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				className="mt-1 inline-flex items-center gap-1 self-start text-muted-foreground text-xs hover:text-foreground"
			>
				<ChevronDown
					className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
				/>
				{open ? "Tutup" : "Lihat selengkapnya"}
			</button>

			{open ? (
				<div className="mt-3 space-y-1 border-t pt-3 text-sm">
					<Baris k="Pelapor" v={r.nama_pelapor} />
					<div className="flex justify-between gap-3">
						<span className="text-muted-foreground">Kontak</span>
						{/* tel: link — pengurus di HP bisa langsung menelepon pelapor. */}
						<a
							href={`tel:${r.no_hp_pelapor}`}
							className="inline-flex items-center gap-1 font-medium text-primary"
						>
							<Phone className="size-3.5" /> {r.no_hp_pelapor}
						</a>
					</div>
					{r.catatan_pengurus ? (
						<div className="mt-2 rounded-md bg-muted p-2.5">
							<p className="font-medium text-xs">Catatan pengurus:</p>
							<p className="text-muted-foreground text-xs">
								{r.catatan_pengurus}
							</p>
						</div>
					) : null}
				</div>
			) : null}

			{terbuka ? (
				<div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
					{r.status_aduan === "BARU" ? (
						<Button
							size="sm"
							variant="outline"
							className="h-10"
							onClick={() => onAksi("DIPROSES")}
						>
							Proses
						</Button>
					) : null}
					<Button size="sm" className="h-10" onClick={() => onAksi("SELESAI")}>
						Selesai
					</Button>
					<Button
						size="sm"
						variant="ghost"
						className="h-10 text-destructive"
						onClick={() => onAksi("DITOLAK")}
					>
						Tolak
					</Button>
				</div>
			) : null}
		</Card>
	);
}

function Baris({ k, v }: { k: string; v: string }) {
	return (
		<div className="flex justify-between gap-3">
			<span className="text-muted-foreground">{k}</span>
			<span className="text-right font-medium">{v || "—"}</span>
		</div>
	);
}

/** Antrean kosong. Nada berbeda per tab: kosong itu kabar baik atau belum ada. */
