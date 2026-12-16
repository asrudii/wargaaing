"use client";

import { Badge } from "@/components/ui/badge";

const TONE: Record<string, string> = {
	MENUNGGU: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
	DISETUJUI: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
	DITOLAK: "bg-red-500/10 text-red-700 dark:text-red-400",
	DIBATALKAN: "bg-muted text-muted-foreground",
};

const LABEL: Record<string, string> = {
	MENUNGGU: "Menunggu",
	DISETUJUI: "Disetujui",
	DITOLAK: "Ditolak",
	DIBATALKAN: "Dibatalkan",
};

export function StatusSuratBadge({ status }: { status: string }) {
	return (
		<Badge variant="secondary" className={TONE[status] ?? ""}>
			{LABEL[status] ?? status}
		</Badge>
	);
}

/** Umur permohonan dalam hari — dipakai menandai antrean yang menua. */
export function umurHari(iso: string): number {
	if (!iso) return 0;
	const t = new Date(iso).getTime();
	if (Number.isNaN(t)) return 0;
	return Math.floor((Date.now() - t) / 86_400_000);
}
