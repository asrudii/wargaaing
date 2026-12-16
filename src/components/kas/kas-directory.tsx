"use client";

import { Download, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { KasBadge } from "@/components/kas/kas-badge";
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
import { type KasRow, qsKas, useKasList } from "@/lib/queries/kas";
import type { FilterKas } from "@/lib/schemas/kas";
import { bulanSekarang, rentangBulan } from "@/lib/services/tanggal";
import { rupiah } from "@/lib/utils";

/** Rentang eksplisit MENGGANTIKAN bulan (server: rentang menang). */
const adaRentang = (f: FilterKas) => Boolean(f.dari || f.sampai);

/**
 * Saringan awal halaman: BULAN BERJALAN (permintaan Udi 2026-10-17 —
 * "filter date by default bulan ini").
 *
 * Dihitung dari komponen LOKAL (`bulanSekarang`/`rentangBulan`), bukan
 * `new Date().toISOString()`: yang itu membaca bulan UTC, dan di WIB sebelum
 * pukul 07:00 masih bulan lalu.
 *
 * `Reset` di popover kembali KE SINI, bukan ke "tanpa saringan" — dan melepas
 * pil rentang tetap cara melihat seluruh buku, jadi kedua perilaku tetap bisa
 * dicapai tanpa tombol tambahan.
 */
function saringanAwal(): FilterKas {
	return rentangBulan(bulanSekarang()) ?? {};
}

/**
 * Halaman Kas (PRD §4.1). Ringkasan: Saldo (sepanjang masa) + Masuk/Keluar
 * periode terpilih. Saldo sengaja tidak ikut difilter — itu angka yang dicari
 * orang di buku kas; memfilternya membuat saldo berubah-ubah dan tak bisa
 * dicocokkan dengan uang di tangan.
 *
 * Saringan: SATU tombol popover berisi jenis/kategori/rentang tanggal
 * (permintaan Udi 2026-09-23, pola §7). Tanpa rentang, seluruh buku tampil.
 *
 * Penggeser bulan DIBUANG (2026-10-17, permintaan Udi) karena dua hal nyata:
 * (1) ia menimpa-diri dengan rentang tanggal — dua kontrol periode di satu
 * halaman membuat buku kosong tanpa sebab yang terbaca; dan (2) penggesernya
 * sendiri salah bulan di WIB — `new Date("YYYY-MM-01T00:00:00")` itu tengah
 * malam LOKAL, lalu `toISOString()` memindahkannya ke UTC (−7 jam), sehingga
 * "bulan berikutnya" mendarat di bulan yang sama dan "sebelumnya" melompat DUA
 * bulan. Rentang tanggal tak punya kelas bug itu: nilainya YYYY-MM-DD apa
 * adanya, tanpa bolak-balik lewat UTC.
 */
export function KasDirectory() {
	// `awal` dihitung SEKALI: identitasnya dipakai `Reset` sebagai tujuan.
	const [awal] = useState<FilterKas>(saringanAwal);
	const [saring, setSaring] = useState<FilterKas>(awal);
	const [catatOpen, setCatatOpen] = useState(false);
	const [koreksi, setKoreksi] = useState<KasRow | null>(null);
	const adaRentangTanggal = adaRentang(saring);
	const { data, isLoading, isError, error, refetch } = useKasList(saring);

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return (
			<Galat
				judul="Gagal memuat kas."
				pesan={error instanceof Error ? error.message : undefined}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const rows = data?.rows ?? [];
	const ringkasan = data?.ringkasan ?? { saldo: 0, masuk: 0, keluar: 0 };
	/**
	 * Tanpa rentang, angka Masuk/Keluar berarti sepanjang masa — sama seperti
	 * saldo. Menuliskannya lebih jujur daripada diam.
	 */
	const labelPeriode = adaRentangTanggal
		? labelRentang(saring.dari, saring.sampai)
		: "sepanjang masa";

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
						<p className="text-muted-foreground text-xs">
							Periode {labelPeriode}
						</p>
						<div className="flex flex-wrap gap-4 text-sm">
							<span className="tabular-nums">
								<KasBadge tone="hijau">Masuk</KasBadge>{" "}
								{rupiah(ringkasan.masuk)}
							</span>
							<span className="tabular-nums">
								<KasBadge tone="merah">Keluar</KasBadge>{" "}
								{rupiah(ringkasan.keluar)}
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
					<KasFilter
						filter={saring}
						onChange={setSaring}
						defaultFilter={awal}
					/>
					{/* Ekspor mengikuti saringan yang sedang tampil: `href` dibentuk dari
					    `saring` yang sama dengan yang dikirim ke daftar, jadi berkas yang
					    diunduh tidak pernah berbeda dari yang dilihat (§8). */}
					<Button asChild variant="outline" className="h-9 gap-1.5">
						<a
							href={`/api/v1/kas/export${qsKas(saring) ? `?${qsKas(saring)}` : ""}`}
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
							? `Belum ada transaksi di ${labelPeriode}.`
							: "Belum ada transaksi di buku kas."
					}
				/>
			) : (
				<div className="space-y-3">
					{rows.map((r) => (
						<KasCard key={r.id_kas} r={r} onKoreksi={() => setKoreksi(r)} />
					))}
				</div>
			)}

			<KasCatatDialog open={catatOpen} onOpenChange={setCatatOpen} />
			<KasKoreksiDialog row={koreksi} onClose={() => setKoreksi(null)} />
		</div>
	);
}
