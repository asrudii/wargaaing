"use client";

import { ChevronDown, Phone } from "lucide-react";
import { useState } from "react";
import { StatusSuratBadge, umurHari } from "@/components/surat/badges";
import type { AksiSurat } from "@/components/surat/surat-aksi-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { SuratRow } from "@/lib/queries/surat";

/**
 * Satu permohonan surat sebagai kartu. Kartu (bukan tabel) karena keperluan
 * adalah teks bebas dan pengurus perlu membacanya utuh sebelum memutuskan.
 */
export function SuratCard({
	r,
	onAksi,
}: {
	r: SuratRow;
	onAksi: (aksi: AksiSurat) => void;
}) {
	const [open, setOpen] = useState(false);
	const umur = umurHari(r.dibuat_pada);
	const menunggu = r.status_surat === "MENUNGGU";
	const menua = menunggu && umur >= 2;

	return (
		<Card className="gap-0 p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<div className="flex flex-wrap items-center gap-1.5">
						<StatusSuratBadge status={r.status_surat} />
						{menua ? (
							<span className="text-amber-600 text-xs dark:text-amber-400">
								{umur} hari menunggu
							</span>
						) : null}
					</div>
					<p className="font-medium text-sm leading-snug">{r.jenis_surat}</p>
					<p className="truncate text-muted-foreground text-xs">
						{r.nama_pemohon}
					</p>
				</div>
				<span className="shrink-0 font-mono text-[11px] text-muted-foreground">
					{r.nomor_tiket}
				</span>
			</div>

			<p
				className={`mt-3 text-sm leading-relaxed ${open ? "" : "line-clamp-2"}`}
			>
				<span className="text-muted-foreground">Keperluan: </span>
				{r.keperluan}
			</p>

			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				className="mt-1 inline-flex items-center gap-1 self-start text-muted-foreground text-xs hover:text-foreground"
			>
				<ChevronDown
					className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
				/>
				{open ? "Tutup" : "Lihat data pemohon"}
			</button>

			{open ? (
				<div className="mt-3 space-y-1 border-t pt-3 text-sm">
					<Baris k="NIK" v={r.nik_pemohon} />
					<Baris k="No. KK" v={r.no_kk} />
					<Baris
						k="Alamat"
						v={[r.alamat, r.blok_gang].filter(Boolean).join(", ")}
					/>
					<div className="flex justify-between gap-3">
						<span className="text-muted-foreground">Kontak</span>
						<a
							href={`tel:${r.no_hp}`}
							className="inline-flex items-center gap-1 font-medium text-primary"
						>
							<Phone className="size-3.5" /> {r.no_hp}
						</a>
					</div>
					{r.nomor_surat ? <Baris k="Nomor surat" v={r.nomor_surat} /> : null}
					{r.kode_verifikasi ? (
						<Baris k="Kode verifikasi" v={r.kode_verifikasi} />
					) : null}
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

			<div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
				{menunggu ? (
					<>
						<Button
							size="sm"
							className="h-10"
							onClick={() => onAksi("DISETUJUI")}
						>
							Setujui
						</Button>
						<Button
							size="sm"
							variant="ghost"
							className="h-10 text-destructive"
							onClick={() => onAksi("DITOLAK")}
						>
							Tolak
						</Button>
					</>
				) : null}
				{r.status_surat === "DISETUJUI" ? (
					<Button
						size="sm"
						variant="outline"
						className="h-10 text-destructive"
						onClick={() => onAksi("DIBATALKAN")}
					>
						Batalkan
					</Button>
				) : null}
			</div>
		</Card>
	);
}

function Baris({ k, v }: { k: string; v: string }) {
	return (
		<div className="flex justify-between gap-3">
			<span className="shrink-0 text-muted-foreground">{k}</span>
			<span className="text-right font-medium">{v || "—"}</span>
		</div>
	);
}
