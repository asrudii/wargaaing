"use client";

import { Badge } from "@/components/ui/badge";

/** Warna status aduan — dipakai di antrean pengurus. */
const TONE: Record<string, string> = {
	BARU: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
	DIPROSES: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
	SELESAI: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
	DITOLAK: "bg-red-500/10 text-red-700 dark:text-red-400",
};

const URGENSI_TONE: Record<string, string> = {
	Tinggi: "bg-red-500/10 text-red-700 dark:text-red-400",
	Sedang: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
	Rendah: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: string }) {
	return (
		<Badge className={TONE[status] ?? "bg-muted text-muted-foreground"}>
			{status}
		</Badge>
	);
}

export function UrgensiBadge({ urgensi }: { urgensi: string }) {
	if (!urgensi) return null;
	return (
		<Badge
			variant="outline"
			className={URGENSI_TONE[urgensi] ?? "bg-muted text-muted-foreground"}
		>
			{urgensi}
		</Badge>
	);
}

/** Tanggal ringkas untuk daftar (id-ID). */
export function tanggalRingkas(iso: string): string {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "—";
	return d.toLocaleDateString("id-ID", {
		day: "numeric",
		month: "short",
		year: "2-digit",
	});
}

/**
 * Umur aduan dalam hari. Dipakai untuk menandai aduan yang menua —
 * antrean tanpa penanda umur membuat aduan lama tenggelam di bawah.
 */
export function umurHari(iso: string): number | null {
	if (!iso) return null;
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return null;
	return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}
