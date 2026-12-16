/**
 * Render a NIK. Only pengurus (RW) can reach these views (§4), so the full
 * number is shown — no masking.
 * ponytail: keeps the NikMasked name/API so callers don't change.
 * add masking back here (slice last 4) if a lower-trust role ever sees NIK.
 */
export function NikMasked({ nik }: { nik: string }) {
	if (!nik) return <span className="text-muted-foreground">—</span>;
	return <span className="tabular-nums">{nik}</span>;
}
