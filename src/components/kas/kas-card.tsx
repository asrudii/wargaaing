"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { KasBadge } from "@/components/kas/kas-badge";
import type { KasRow } from "@/lib/queries/kas";
import { rupiah } from "@/lib/utils";

/**
 * Kartu transaksi kas (PRD §4.1, §7).
 *
 * Baris yang sudah dikoreksi DITAMPILKAN, bukan disembunyikan — buku besar
 * append-only, coret visual justru bukti auditnya (§3). Entri baliknya sendiri
 * tampil sebagai baris normal (bukan coret) supaya angka di layar bisa
 * dijumlahkan pembaca dan cocok dengan saldo.
 */
export function KasCard({
	r,
	onKoreksi,
}: {
	r: KasRow;
	onKoreksi?: () => void;
}) {
	const masuk = r.jenis === "MASUK";
	const tercoret = r._tercoret === "TRUE";
	const storno = r.is_storno === "TRUE";

	return (
		<div
			className={
				tercoret
					? "rounded-xl border border-dashed bg-card p-3.5 opacity-60"
					: "rounded-xl border bg-card p-3.5"
			}
		>
			<div className="flex items-start gap-3">
				<div
					className={
						masuk
							? "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
							: "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400"
					}
				>
					{masuk ? (
						<ArrowDownLeft className="size-4" />
					) : (
						<ArrowUpRight className="size-4" />
					)}
				</div>

				<div className="min-w-0 flex-1 space-y-1">
					<div className="flex items-baseline justify-between gap-2">
						<p
							className={
								tercoret
									? "truncate font-medium text-sm line-through"
									: "truncate font-medium text-sm"
							}
						>
							{r.keterangan || "(tanpa keterangan)"}
						</p>
						<p
							className={
								tercoret
									? "shrink-0 font-semibold text-sm tabular-nums line-through"
									: "shrink-0 font-semibold text-sm tabular-nums"
							}
						>
							{masuk ? "+" : "−"}
							{rupiah(Number(r.nominal ?? 0))}
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						<KasBadge tone={masuk ? "hijau" : "merah"}>
							{r.jenis === "MASUK" ? "Masuk" : "Keluar"}
						</KasBadge>
						<span className="text-muted-foreground text-xs">
							{(r.kategori || "LAIN_LAIN").replace(/_/g, " ").toLowerCase()}
						</span>
						<span className="text-muted-foreground text-xs">·</span>
						<span className="text-muted-foreground text-xs tabular-nums">
							{r.tanggal}
						</span>
						{storno ? <KasBadge tone="biru">Koreksi</KasBadge> : null}
						{r._id_rt ? (
							<KasBadge tone="abu">{r._nama_rt || r._id_rt}</KasBadge>
						) : null}
					</div>
				</div>

				{onKoreksi && !tercoret && !storno ? (
					<button
						type="button"
						onClick={onKoreksi}
						className="shrink-0 self-center rounded-md px-2 py-1 text-muted-foreground text-xs hover:bg-accent hover:text-foreground"
					>
						Koreksi
					</button>
				) : null}
			</div>
		</div>
	);
}
