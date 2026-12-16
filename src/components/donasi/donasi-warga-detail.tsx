"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DonasiCard } from "@/components/donasi/donasi-card";
import { KontribusiFormDialog } from "@/components/donasi/kontribusi-form-dialog";
import { Galat, Kosong, Memuat } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { useDonasiDetail } from "@/lib/queries/donasi";
import { LABEL_METODE, type MetodePembayaran } from "@/lib/schemas/donasi";

/**
 * Rincian satu kegiatan untuk WARGA (§7): progres + daftar pemberi.
 *
 * Nama pemberi yang memilih anonim sudah menjadi "Hamba Allah" dari SERVER —
 * komponen ini tidak pernah menerima nama aslinya, jadi tidak ada yang bisa
 * bocor lewat HTML.
 */
export function DonasiWargaDetail({ id }: { id: string }) {
	const { data, isLoading, isError, error, refetch } = useDonasiDetail(id);
	const [open, setOpen] = useState(false);

	if (isLoading) {
		return <Memuat label="Memuat donasi…" />;
	}
	if (isError || !data) {
		return (
			<div className="space-y-3">
				<Galat
					judul={(error as Error)?.message ?? "Donasi tidak ditemukan."}
					onCobaLagi={() => refetch()}
				/>
				<Button variant="outline" size="sm" asChild>
					<Link href="/donasi-warga">
						<ArrowLeft className="size-4" /> Kembali
					</Link>
				</Button>
			</div>
		);
	}

	const r = data.row;
	// Daftar pemberi di jalur warga: hanya yang sudah DIVERIFIKASI, dan baris
	// koreksi tidak ditampilkan (warga tidak perlu membaca seluk-beluk audit).
	const pemberi = data.kontribusi.filter(
		(k) =>
			k.status === "DIVERIFIKASI" &&
			k.is_storno !== "TRUE" &&
			k._tercoret !== "TRUE",
	);

	return (
		<div className="space-y-5">
			<Button variant="ghost" size="sm" asChild>
				<Link href="/donasi-warga">
					<ArrowLeft className="size-4" /> Semua donasi
				</Link>
			</Button>

			<DonasiCard item={data} />

			{data.bisaTerimaDonasi ? (
				<Button onClick={() => setOpen(true)}>Saya mau berdonasi</Button>
			) : (
				<p className="text-muted-foreground text-sm">
					Donasi ini sudah ditutup. Terima kasih untuk yang sudah
					berpartisipasi.
				</p>
			)}

			<div className="space-y-2">
				<p className="font-medium text-sm">
					Yang sudah berdonasi{" "}
					<span className="text-muted-foreground">({pemberi.length})</span>
				</p>
				{pemberi.length === 0 ? (
					<Kosong
						ikon="donasiWarga"
						judul="Belum ada donasi terverifikasi."
						petunjuk="Jadilah yang pertama."
					/>
				) : (
					<ul className="divide-y rounded-xl border">
						{pemberi.map((k) => (
							<li
								key={k.id_kontribusi}
								className="flex items-center justify-between gap-2 p-3"
							>
								<div className="min-w-0">
									<p className="truncate text-sm">
										{k.nama_pemberi || "Hamba Allah"}
									</p>
									<p className="text-muted-foreground text-xs">
										{k.tanggal}
										{k.metode_pembayaran
											? ` · ${
													LABEL_METODE[
														k.metode_pembayaran as MetodePembayaran
													] ?? k.metode_pembayaran
												}`
											: ""}
									</p>
								</div>
								<p className="shrink-0 text-sm tabular-nums">
									Rp{Number(k.nominal ?? 0).toLocaleString("id-ID")}
								</p>
							</li>
						))}
					</ul>
				)}
			</div>

			<KontribusiFormDialog
				idDonasi={id}
				bankTujuan={r.bank_tujuan}
				nomorTujuan={r.nomor_tujuan}
				open={open}
				onOpenChange={setOpen}
			/>
		</div>
	);
}
