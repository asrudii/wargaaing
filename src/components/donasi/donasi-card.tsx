"use client";

import { CalendarDays, Target, Users } from "lucide-react";
import { KasBadge } from "@/components/kas/kas-badge";
import type { DonasiItem, DonasiRow } from "@/lib/queries/donasi";
import { rupiah } from "@/lib/utils";

/** Warna bar progres: abu saat belum mulai, hijau saat target tercapai. */
function warnaBar(persen: number, tercapai: boolean): string {
	if (tercapai) return "bg-emerald-500";
	if (persen >= 50) return "bg-sky-500";
	return "bg-amber-500";
}

/**
 * Bar progres gaya kitabisa.com (§7).
 *
 * Kelebihan donasi TIDAK menampilkan lebih dari 100%: bar-nya dijepit, dan
 * kelebihan dilaporkan sebagai angka, bukan sebagai bar yang melewati wadahnya.
 * `persen` sudah dijepit di server; dijepit lagi di sini supaya komponen ini
 * tetap benar walau dipakai dengan data lain.
 */
export function DonasiProgress({
	terkumpul,
	target,
	persen,
	padat = false,
}: {
	terkumpul: number;
	target: number;
	persen: number;
	padat?: boolean;
}) {
	const p = Math.max(0, Math.min(100, persen));
	const tercapai = target > 0 && terkumpul >= target;
	return (
		<div className="space-y-1.5">
			<div className="flex items-baseline justify-between gap-2">
				<p className="font-semibold text-sm tabular-nums">
					{rupiah(terkumpul)}
				</p>
				<p className="text-muted-foreground text-xs tabular-nums">
					dari {rupiah(target)}
				</p>
			</div>
			<div className="h-2 w-full overflow-hidden rounded-full bg-muted">
				<div
					className={`h-full rounded-full transition-all ${warnaBar(p, tercapai)}`}
					style={{ width: `${p}%` }}
				/>
			</div>
			{padat ? null : (
				<div className="flex items-center justify-between gap-2">
					<p className="text-muted-foreground text-xs tabular-nums">
						{p}% tercapai
					</p>
					{tercapai ? (
						<KasBadge tone="hijau">Target terlampaui</KasBadge>
					) : null}
				</div>
			)}
		</div>
	);
}

/** Satu kartu kegiatan donasi (§7). Dipakai jalur pengurus maupun warga. */
export function DonasiCard({
	item,
	anak,
	aksi,
}: {
	item: DonasiItem;
	anak?: React.ReactNode;
	aksi?: React.ReactNode;
}) {
	const r: DonasiRow = item.row;
	const target = Number(r.target ?? 0);
	return (
		<div className="space-y-3 rounded-xl border bg-card p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<p className="font-semibold text-base leading-snug">{r.judul}</p>
					{r.deskripsi ? (
						<p className="text-muted-foreground text-sm">{r.deskripsi}</p>
					) : null}
				</div>
				<div className="flex shrink-0 flex-col items-end gap-1">
					<KasBadge tone={item.bisaTerimaDonasi ? "hijau" : "abu"}>
						{item.bisaTerimaDonasi ? "Dibuka" : "Ditutup"}
					</KasBadge>
					{r.tenggat ? (
						<span className="text-muted-foreground text-xs tabular-nums">
							s/d {r.tenggat}
						</span>
					) : null}
				</div>
			</div>

			<DonasiProgress
				terkumpul={item.terkumpul}
				target={target}
				persen={item.persen}
			/>

			<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
				<span className="inline-flex items-center gap-1">
					<Users className="size-3.5" />
					{item.jumlahKontribusi} donasi terverifikasi
				</span>
				{/* Mode "Semua RT": tanpa badge ini kegiatan dari RT berbeda tampak
				    seperti satu daftar yang sama. Pola sama dengan kas-card. */}
				{r._id_rt ? (
					<KasBadge tone="abu">{r._nama_rt || r._id_rt}</KasBadge>
				) : null}
				{r.tenggat ? (
					<span className="inline-flex items-center gap-1">
						<CalendarDays className="size-3.5" />
						{r.tenggat}
					</span>
				) : null}
				{r.bank_tujuan || r.nomor_tujuan ? (
					<span className="inline-flex items-center gap-1">
						<Target className="size-3.5" />
						{[r.bank_tujuan, r.nomor_tujuan].filter(Boolean).join(" ")}
					</span>
				) : null}
			</div>

			{aksi ? <div className="flex flex-wrap gap-2 pt-1">{aksi}</div> : null}
			{anak}
		</div>
	);
}
