"use client";

import { Download, Landmark, Plus } from "lucide-react";
import { useState } from "react";
import { KasCard } from "@/components/kas/kas-card";
import { KasCatatDialog } from "@/components/kas/kas-catat-dialog";
import {
	KasFilter,
	KasFilterPil,
	labelRentang,
} from "@/components/kas/kas-filter";
import { KasKoreksiDialog } from "@/components/kas/kas-koreksi-dialog";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { type KasRow, qsKas, useKasRw } from "@/lib/queries/kas";
import type { FilterKas } from "@/lib/schemas/kas";
import { rupiah } from "@/lib/utils";

/** Rentang eksplisit MENGGANTIKAN bulan (server: rentang menang). */
const adaRentang = (f: FilterKas) => Boolean(f.dari || f.sampai);

/**
 * Buku Kas RW — milik RW SENDIRI.
 *
 * DIUBAH Udi 2026-09-28: "kas rw itu harus punya sendiri, bukan gabungan kas
 * dari RT. ganti jadi private untuk RW seperti per RT. jadi RW juga punya kas.
 * bisa nambah keluar yang tidak melibatkan RT."
 *
 * Bentuk lama: rekap GABUNGAN kas tiap RT, read-only, dengan tab per-RT supaya
 * RW bisa menelusuri angka janggal. Model itu sudah tidak dipakai — buku RW
 * bukan penjumlahan buku RT, ia buku sendiri (tab `kas_rw`), dan RW mencatat
 * uangnya sendiri lewat "Catat".
 *
 * Yang DIPERTAHANKAN dari bentuk lama: saringan jenis/kategori/rentang tanggal
 * dan ekspor CSV, karena keduanya memang berguna untuk buku apa pun. Yang
 * DIBUANG: tab per-RT dan penanda `_nama_rt` pada baris — tak ada RT untuk
 * ditandai di buku ini, dan menyisakan tab pilihan RT hanya akan menyesatkan.
 *
 * Penggeser bulan ikut DIBUANG 2026-10-17 (sama seperti /kas): rentang tanggal
 * sudah ada di filter, dan penggesernya sendiri salah bulan di WIB.
 *
 * Privat seperti kas RT: halaman ini hanya untuk `rw` + `superadmin`. Warga dan
 * pengurus RT memakai buku RT-nya di halaman Kas.
 */
export function KasRw() {
	const [saring, setSaring] = useState<FilterKas>({});
	const [catatOpen, setCatatOpen] = useState(false);
	const [koreksi, setKoreksi] = useState<KasRow | null>(null);
	const adaRentangTanggal = adaRentang(saring);
	const { data, isLoading, isError, error, refetch } = useKasRw(saring);

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return (
			<Galat
				judul="Gagal memuat kas RW."
				pesan={error instanceof Error ? error.message : undefined}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const rows = data?.rows ?? [];
	const ringkasan = data?.ringkasan ?? { saldo: 0, masuk: 0, keluar: 0 };
	/** Tanpa rentang, angka Masuk/Keluar berarti sepanjang masa — sama seperti saldo. */
	const labelPeriode = adaRentangTanggal
		? labelRentang(saring.dari, saring.sampai)
		: "sepanjang masa";

	return (
		<div className="space-y-4">
			<Card>
				<CardContent className="space-y-3 pt-6">
					<div className="flex items-center gap-2 text-muted-foreground text-sm">
						<Landmark className="size-4" />
						Saldo kas RW sepanjang masa
					</div>
					<p className="font-semibold text-3xl tabular-nums">
						{rupiah(ringkasan.saldo)}
					</p>
					<p className="text-muted-foreground text-xs">
						Buku kas RW sendiri — terpisah dari kas tiap RT.
					</p>
					<div className="space-y-1">
						<p className="text-muted-foreground text-xs">
							Periode {labelPeriode}
						</p>
						<div className="flex flex-wrap gap-4 text-sm">
							<span className="tabular-nums">
								Masuk {rupiah(ringkasan.masuk)}
							</span>
							<span className="tabular-nums">
								Keluar {rupiah(ringkasan.keluar)}
							</span>
						</div>
					</div>
				</CardContent>
			</Card>

			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-1">
					<span className="text-muted-foreground text-sm">
						{rows.length} transaksi
					</span>
				</div>
				<div className="flex items-center gap-2">
					<KasFilter filter={saring} onChange={setSaring} />
					{/* Ekspor mengikuti saringan yang sedang tampil, sama seperti kas
					    RT — berkas yang diunduh tak pernah beda dari yang dilihat. */}
					<Button asChild variant="outline" className="h-9 gap-1.5">
						<a
							href={`/api/v1/kas/rw/export${qsKas(saring) ? `?${qsKas(saring)}` : ""}`}
						>
							<Download className="size-4" /> CSV
						</a>
					</Button>
					<Button onClick={() => setCatatOpen(true)} className="h-9 gap-1.5">
						<Plus className="size-4" /> Catat
					</Button>
				</div>
			</div>

			<KasFilterPil filter={saring} onChange={setSaring} />

			{rows.length === 0 ? (
				<Kosong
					ikon="kas"
					judul={
						adaRentangTanggal
							? `Belum ada transaksi RW di ${labelPeriode}.`
							: "Belum ada transaksi di buku kas RW."
					}
				/>
			) : (
				<div className="space-y-3">
					{rows.map((r) => (
						<KasCard key={r.id_kas} r={r} onKoreksi={() => setKoreksi(r)} />
					))}
				</div>
			)}

			<KasCatatDialog open={catatOpen} onOpenChange={setCatatOpen} buku="rw" />
			<KasKoreksiDialog
				row={koreksi}
				onClose={() => setKoreksi(null)}
				buku="rw"
			/>
		</div>
	);
}
