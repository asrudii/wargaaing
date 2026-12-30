/**
 * NIK self-validation (§6.6). An Indonesian NIK is structured:
 *   PPKKCC · DDMMYY · SSSS
 *   6 area digits · 6 birth-date digits · 4 sequence digits
 * Women have +40 added to the DD field. We parse the embedded birth date
 * and sex, then the caller cross-checks them against the entered values.
 *
 * This is a WARNING source, not a hard block (§6.6): legacy pre-SIAK NIKs
 * exist and blocking them would strand real people. Pure + server/client safe.
 */

export type NikParsed = {
	/** ISO YYYY-MM-DD parsed from the NIK, or null if the date is impossible. */
	tanggalLahir: string | null;
	/** Sex encoded by the +40 day rule. */
	jenisKelamin: "Laki-laki" | "Perempuan";
};

/**
 * Parse the birth date + sex embedded in a 16-digit NIK.
 * Returns null when the NIK isn't 16 digits (nothing to derive).
 *
 * Century heuristic: a 2-digit year YY maps to 2000+YY if that lands on or
 * before the current year, else 1900+YY — the standard SIAK interpretation.
 */
export function parseNik(
	nik: string,
	now: Date = new Date(),
): NikParsed | null {
	if (!/^\d{16}$/.test(nik)) return null;

	let dd = Number(nik.slice(6, 8));
	const mm = Number(nik.slice(8, 10));
	const yy = Number(nik.slice(10, 12));

	const perempuan = dd > 40;
	if (perempuan) dd -= 40;

	const jenisKelamin = perempuan ? "Perempuan" : "Laki-laki";

	// Resolve century, then validate the calendar date really exists.
	const currentYY = now.getFullYear() % 100;
	const year = yy <= currentYY ? 2000 + yy : 1900 + yy;

	const tanggalLahir = validDate(year, mm, dd)
		? `${year}-${pad(mm)}-${pad(dd)}`
		: null;

	return { tanggalLahir, jenisKelamin };
}

/** True when (y,m,d) is a real calendar date — guards 31 Feb, month 13, etc. */
function validDate(y: number, m: number, d: number): boolean {
	if (m < 1 || m > 12 || d < 1 || d > 31) return false;
	const dt = new Date(Date.UTC(y, m - 1, d));
	return (
		dt.getUTCFullYear() === y &&
		dt.getUTCMonth() === m - 1 &&
		dt.getUTCDate() === d
	);
}

function pad(n: number): string {
	return String(n).padStart(2, "0");
}

export type NikMismatch = {
	tanggalLahir: boolean;
	jenisKelamin: boolean;
};

/**
 * Compare a NIK's embedded date/sex against the entered values.
 * Returns per-field mismatch flags, or null when the NIK can't be parsed
 * (too short / not yet typed) so the caller shows nothing.
 */
export function nikMismatch(
	nik: string,
	tanggalLahir: string,
	jenisKelamin: string,
	now: Date = new Date(),
): NikMismatch | null {
	const parsed = parseNik(nik, now);
	return parsed ? bandingkanNik(parsed, tanggalLahir, jenisKelamin) : null;
}

function bandingkanNik(
	parsed: NikParsed,
	tanggalLahir: string,
	jenisKelamin: string,
): NikMismatch {
	return {
		// Only flag the date when the NIK yielded a valid one to compare.
		tanggalLahir:
			parsed.tanggalLahir !== null && parsed.tanggalLahir !== tanggalLahir,
		jenisKelamin: parsed.jenisKelamin !== jenisKelamin,
	};
}

/** Human-readable warning text for §6.6, or null when nothing mismatches. */
export function nikWarning(
	nik: string,
	tanggalLahir: string,
	jenisKelamin: string,
	now: Date = new Date(),
): string | null {
	const parsed = parseNik(nik, now);
	if (!parsed) return null;
	const m = bandingkanNik(parsed, tanggalLahir, jenisKelamin);
	if (!m.tanggalLahir && !m.jenisKelamin) return null;

	const tgl = parsed.tanggalLahir
		? formatTanggalId(parsed.tanggalLahir)
		: "(tidak valid)";
	return `NIK ini menunjukkan tanggal lahir ${tgl} dan jenis kelamin ${parsed.jenisKelamin}, tetapi data yang diisi berbeda. Mohon periksa kembali.`;
}

/** 1985-08-17 → "17-08-1985" (dd-mm-yyyy, matches the PRD warning example). */
function formatTanggalId(iso: string): string {
	const [y, m, d] = iso.split("-");
	return `${d}-${m}-${y}`;
}
