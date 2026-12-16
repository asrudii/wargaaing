"use client";

import { CalendarDays, HandHeart, Target } from "lucide-react";
import { useState } from "react";
import { DonasiProgress } from "@/components/donasi/donasi-card";
import { KontribusiFormDialog } from "@/components/donasi/kontribusi-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardFooter,
	CardHeader,
} from "@/components/ui/card";
import type { DonasiPublikItem } from "@/lib/queries/donasi";

/** "31 Agu 2026" — tenggat dibaca manusia, bukan `2026-08-31`. */
function tanggalRingkas(iso?: string): string {
	if (!iso) return "";
	const d = new Date(`${iso}T00:00:00`);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleDateString("id-ID", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

/** Berapa hari lagi tenggatnya. Negatif = sudah lewat. */
function sisaHari(iso?: string): number | null {
	if (!iso) return null;
	const d = new Date(`${iso}T00:00:00`);
	if (Number.isNaN(d.getTime())) return null;
	const hari = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
	return hari;
}

/**
 * Satu kegiatan donasi untuk TAMU.
 *
 * Sengaja bukan `DonasiCard` yang dipakai warga: kartu itu membawa aksi
 * pengurus (ubah/tutup) dan tautan riwayat — keduanya tidak ada artinya bagi
 * tamu, dan menyembunyikannya dengan banyak kondisi di dalam satu komponen
 * membuat jalur warga ikut berisiko berubah. Yang dibagi adalah bagian yang
 * memang sama: `DonasiProgress`.
 *
 * Bedanya dengan kartu warga: TIDAK ada tautan "Donasi Saya" dan TIDAK ada
 * daftar pemberi. Keduanya butuh akun.
 */
export function DonasiPublikKartu({
	donasi,
	slugRt,
}: {
	donasi: DonasiPublikItem;
	slugRt: string | null;
}) {
	const [buka, setBuka] = useState(false);
	const target = Number(donasi.target) || 0;
	const hari = sisaHari(donasi.tenggat);
	const bisa = donasi.bisaTerimaDonasi;

	return (
		<Card>
			<CardHeader className="space-y-2">
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div className="min-w-0 space-y-1">
						<h3 className="font-semibold text-base leading-tight">
							{donasi.judul}
						</h3>
						<p className="text-muted-foreground text-xs">{donasi.namaRt}</p>
					</div>
					{bisa ? (
						<Badge variant="secondary" className="gap-1.5 font-normal">
							<HandHeart className="size-3" />
							Dibuka
						</Badge>
					) : (
						<Badge variant="outline" className="font-normal">
							Ditutup
						</Badge>
					)}
				</div>
				{donasi.deskripsi ? (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{donasi.deskripsi}
					</p>
				) : null}
			</CardHeader>

			<CardContent className="space-y-4">
				<DonasiProgress
					terkumpul={donasi.terkumpul}
					target={target}
					persen={donasi.persen}
				/>

				<div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground text-xs">
					<span className="inline-flex items-center gap-1.5">
						<Target className="size-3.5" />
						{donasi.jumlahKontribusi} donatur
					</span>
					{donasi.tenggat ? (
						<span className="inline-flex items-center gap-1.5">
							<CalendarDays className="size-3.5" />
							{hari !== null && hari >= 0
								? `Sisa ${hari} hari — sampai ${tanggalRingkas(donasi.tenggat)}`
								: `Tenggat ${tanggalRingkas(donasi.tenggat)}`}
						</span>
					) : null}
				</div>

				{donasi.bank_tujuan || donasi.nomor_tujuan ? (
					<p className="text-muted-foreground text-xs">
						Transfer ke{" "}
						{[donasi.bank_tujuan, donasi.nomor_tujuan]
							.filter(Boolean)
							.join(" ")}
					</p>
				) : null}
			</CardContent>

			<CardFooter>
				{bisa ? (
					<Button className="h-11 w-full gap-2" onClick={() => setBuka(true)}>
						<HandHeart className="size-4" />
						Saya mau berdonasi
					</Button>
				) : (
					<p className="text-muted-foreground w-full text-center text-sm">
						Kegiatan ini sudah ditutup dan tidak menerima donasi baru.
					</p>
				)}
			</CardFooter>

			{bisa ? (
				<KontribusiFormDialog
					idDonasi={donasi.id}
					open={buka}
					onOpenChange={setBuka}
					bankTujuan={donasi.bank_tujuan}
					nomorTujuan={donasi.nomor_tujuan}
					slugRtPublik={slugRt}
				/>
			) : null}
		</Card>
	);
}
