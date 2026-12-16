"use client";

import { Badge } from "@/components/ui/badge";

/**
 * Badge ber-tone (bukan ber-status) untuk kas. `StatusBadge` bersama memetakan
 * NAMA status verifikasi → warna; di kas yang perlu diwarnai adalah JENIS dan
 * peran baris (masuk/keluar/koreksi/RT), jadi peta tone-nya berbeda.
 */
const TONE: Record<string, string> = {
	hijau: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
	merah: "bg-red-500/10 text-red-700 dark:text-red-400",
	biru: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
	// Untuk nominal yang HARUS dicocokkan pengurus (nominal + kode unik):
	// dibedakan dari badge metode supaya tidak terbaca sebagai satu keterangan.
	kuning: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
	abu: "bg-muted text-muted-foreground",
};

export function KasBadge({
	tone,
	children,
}: {
	tone: keyof typeof TONE;
	children: React.ReactNode;
}) {
	return (
		<Badge className={TONE[tone] ?? TONE.abu} variant="secondary">
			{children}
		</Badge>
	);
}
