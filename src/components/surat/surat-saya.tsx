"use client";

import { Plus, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Kosong, Memuat } from "@/components/shared/state";
import { AjukanSuratForm } from "@/components/surat/ajukan-surat-form";
import { StatusSuratBadge } from "@/components/surat/badges";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { useSuratSaya } from "@/lib/queries/surat";

const TGL = new Intl.DateTimeFormat("id-ID", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

function tgl(iso: string): string {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? "—" : TGL.format(d);
}

/**
 * Halaman "Surat Saya": ajukan + lacak + cetak dalam satu tempat.
 *
 * Kartu, bukan tabel — Udi minta tidak ada tabel di HP, dan daftar ini memang
 * pendek (warga biasanya punya 1-3 permohonan).
 */
export function SuratSaya() {
	const { data, isLoading } = useSuratSaya();
	const [buka, setBuka] = useState(false);

	return (
		<div className="max-w-3xl space-y-5">
			<div className="flex items-start justify-between gap-3">
				<div>
					<h1 className="font-semibold text-2xl">Surat Saya</h1>
					<p className="text-muted-foreground text-sm">
						Ajukan surat pengantar RT, lalu cetak sendiri setelah disetujui.
					</p>
				</div>
				<Dialog open={buka} onOpenChange={setBuka}>
					<DialogTrigger asChild>
						<Button size="sm">
							<Plus className="size-4" />
							Ajukan
						</Button>
					</DialogTrigger>
					<DialogContent className="sm:max-w-md">
						<DialogHeader>
							<DialogTitle>Ajukan surat pengantar</DialogTitle>
						</DialogHeader>
						<AjukanSuratForm onSelesai={() => setBuka(false)} />
					</DialogContent>
				</Dialog>
			</div>

			{isLoading ? (
				<Memuat className="py-10" />
			) : !data || data.length === 0 ? (
				<Kosong
					ikon="surat"
					judul="Belum ada permohonan"
					petunjuk="Tekan Ajukan untuk minta surat pengantar RT."
				/>
			) : (
				<ul className="space-y-3">
					{data.map((s) => (
						<li key={s.nomor_tiket} className="rounded-xl border p-4">
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="truncate font-medium text-sm">
										{s.jenis_surat}
									</p>
									<p className="mt-0.5 font-mono text-muted-foreground text-xs">
										{s.nomor_tiket}
									</p>
								</div>
								<StatusSuratBadge status={s.status_surat} />
							</div>

							<p className="mt-2 line-clamp-2 text-muted-foreground text-xs">
								{s.keperluan}
							</p>

							{s.nomor_surat ? (
								<p className="mt-2 font-mono text-xs">
									Nomor surat: {s.nomor_surat}
								</p>
							) : null}

							{s.catatan_pengurus ? (
								<p className="mt-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs">
									Catatan pengurus: {s.catatan_pengurus}
								</p>
							) : null}

							<div className="mt-3 flex items-center justify-between gap-3">
								<span className="text-muted-foreground text-xs">
									Diajukan {tgl(s.dibuat_pada)}
								</span>
								{s.status_surat === "DISETUJUI" ? (
									<Button asChild size="sm" variant="outline">
										<Link href={`/surat/cetak?tiket=${s.nomor_tiket}`}>
											<Printer className="size-4" />
											Cetak
										</Link>
									</Button>
								) : null}
							</div>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
