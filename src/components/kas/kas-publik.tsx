"use client";

import { ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { useState } from "react";
import { KasCard } from "@/components/kas/kas-card";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useKasPublik } from "@/lib/queries/kas";
import { bulanSekarang, geserBulan, labelBulan } from "@/lib/services/tanggal";
import { rupiah } from "@/lib/utils";

/**
 * Buku kas RT sendiri, untuk WARGA (PRD §7.1). Read-only: tanpa tombol
 * Catat/Koreksi sama sekali — bukan disembunyikan CSS, memang tak ada di
 * pohon komponennya. Saldo = sepanjang masa, masuk/keluar = bulan terpilih
 * (alasan sama dengan halaman pengurus: saldo harus cocok dengan uang di
 * tangan, bukan berubah tiap kali bulan digeser).
 *
 * Di sini penggeser bulan TETAP — halaman warga tidak punya saringan rentang
 * tanggal, jadi ia satu-satunya kontrol periode. Yang diperbaiki 2026-10-17
 * adalah aritmetikanya (lihat `bulanSekarang`/`geserBulan`): versi lama salah
 * bulan di WIB.
 */
export function KasPublik() {
	// `bulanSekarang()` lokal, bukan `toISOString()`: sebelum pukul 07:00 WIB
	// bulan UTC masih bulan lalu, jadi halaman ini terbuka di bulan yang salah.
	const [bulan, setBulan] = useState(() => bulanSekarang());
	const { data, isLoading, isError, refetch } = useKasPublik({ bulan });

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return <Galat judul="Gagal memuat kas." onCobaLagi={() => refetch()} />;
	}

	const rows = data?.rows ?? [];
	const ringkasan = data?.ringkasan ?? { saldo: 0, masuk: 0, keluar: 0 };
	const label = labelBulan(bulan);

	// Updater fungsional: `geser` cepat dua kali berturut-turut tidak boleh
	// membaca `bulan` yang sudah basi.
	function geser(delta: number) {
		setBulan((b) => geserBulan(b, delta));
	}

	return (
		<div className="space-y-4">
			<Card>
				<CardContent className="space-y-3 pt-6">
					<div className="flex items-center gap-2 text-muted-foreground text-sm">
						<Wallet className="size-4" />
						Saldo kas sepanjang masa
					</div>
					<p className="font-semibold text-3xl tabular-nums">
						{rupiah(ringkasan.saldo)}
					</p>
					<div className="space-y-1">
						<p className="text-muted-foreground text-xs">Bulan {label}</p>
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

			<div className="flex items-center gap-1">
				<Button
					variant="outline"
					size="icon"
					className="size-9"
					aria-label="Bulan sebelumnya"
					onClick={() => geser(-1)}
				>
					<ChevronLeft className="size-4" />
				</Button>
				<span className="min-w-[8.5rem] text-center font-medium text-sm capitalize">
					{label}
				</span>
				<Button
					variant="outline"
					size="icon"
					className="size-9"
					aria-label="Bulan berikutnya"
					onClick={() => geser(1)}
				>
					<ChevronRight className="size-4" />
				</Button>
			</div>

			{rows.length === 0 ? (
				<Kosong ikon="kas" judul={`Belum ada transaksi di ${label}.`} />
			) : (
				<div className="space-y-3">
					{rows.map((r) => (
						<KasCard key={r.id_kas} r={r} />
					))}
				</div>
			)}
		</div>
	);
}
