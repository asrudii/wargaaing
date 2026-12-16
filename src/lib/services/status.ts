/** Verification state machine (§7.1). Stored verbatim in status_verifikasi. */
export const STATUS = {
	DRAFT: "DRAFT",
	MENUNGGU: "MENUNGGU VERIFIKASI",
	TERVERIFIKASI: "TERVERIFIKASI",
	PERBAIKAN: "PERLU PERBAIKAN",
} as const;

export type Status = (typeof STATUS)[keyof typeof STATUS];

/** Legal transitions §7.1. Key = from, value = allowed next states. */
const TRANSITIONS: Record<string, Status[]> = {
	[STATUS.DRAFT]: [STATUS.MENUNGGU],
	[STATUS.MENUNGGU]: [STATUS.TERVERIFIKASI, STATUS.PERBAIKAN],
	// Warga mengirim perbaikan → antrean lagi (§7.1). Pengurus juga boleh
	// langsung memutuskan "sudah cukup" tanpa menunggu kiriman ulang — tanpa
	// ini, KK yang telanjur minta perbaikan mustahil disetujui dari tab
	// "Perlu Ditindak" (selalu 409).
	[STATUS.PERBAIKAN]: [STATUS.MENUNGGU, STATUS.TERVERIFIKASI],
	// Warga edit of verified data drops back to MENUNGGU (§7.1).
	[STATUS.TERVERIFIKASI]: [STATUS.MENUNGGU],
};

export function canTransition(from: string, to: Status): boolean {
	return (TRANSITIONS[from] ?? []).includes(to);
}

/**
 * KK yang belum sah dan masih butuh keputusan pengurus: menunggu verifikasi
 * ATAU diminta perbaikan.
 *
 * Tab register dulu hanya menyaring MENUNGGU, sehingga KK berstatus
 * "PERLU PERBAIKAN" tidak muncul di tab mana pun — pengurus kehilangan daftar
 * tindak lanjutnya (laporan 12 Sep).
 */
export function perluDitindak(status: string): boolean {
	return status === STATUS.MENUNGGU || status === STATUS.PERBAIKAN;
}
