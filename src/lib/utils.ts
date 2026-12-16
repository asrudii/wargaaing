import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

const RUPIAH = new Intl.NumberFormat("id-ID", {
	style: "currency",
	currency: "IDR",
	maximumFractionDigits: 0,
});

/** "Rp25.000" — Intl id-ID tanpa desimal (§7 PRD Kas & Iuran). */
export function rupiah(n: number): string {
	return RUPIAH.format(Number.isFinite(n) ? n : 0);
}

/**
 * Ukuran berkas yang bisa dibaca orang: "8,4 MB", "512 KB", "900 B".
 *
 * Satu desimal di MB/KB, tanpa desimal di byte — 1,0 MB terbaca sebagai
 * "1 MB" karena `Intl` membuang nol di belakang koma. Basis 1024 mengikuti
 * yang dipakai server (`MAKS_UKURAN_BERKAS`), supaya angka batas di UI persis
 * sama dengan yang ditegakkan route.
 */
export function ukuranBerkas(bytes: number): string {
	const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	const satuan = [
		{ batas: 1024, nama: "B", desimal: 0 },
		{ batas: 1024 * 1024, nama: "KB", desimal: 1 },
		{ batas: Number.POSITIVE_INFINITY, nama: "MB", desimal: 1 },
	];
	const s = satuan.find((x) => n < x.batas) ?? satuan[0];
	const nilai = s.nama === "B" ? n : n / (s.nama === "KB" ? 1024 : 1024 * 1024);
	return `${new Intl.NumberFormat("id-ID", {
		maximumFractionDigits: s.desimal,
	}).format(nilai)} ${s.nama}`;
}

/**
 * NIK disamarkan: kartu status tampil di area dashboard, bukan layar privat,
 * dan nilai dari server component ikut terserialkan ke payload RSC (terbaca di
 * HTML). Jadi penyamaran harus terjadi SEBELUM nilai itu jadi prop, tidak cukup
 * di JSX. Dipakai dari server dan klien.
 *
 * Kontraknya: TIDAK PERNAH mengembalikan nilai utuh — termasuk untuk NIK cacat
 * (pendek). Karena itu jumlah karakter tersamar dijaga minimal satu; tanpa itu
 * NIK 8 digit akan lolos utuh (4 depan + 4 belakang = seluruh string).
 */
export function maskNik(nik: string): string {
	if (!nik) return "";
	if (nik.length <= 2) return "•".repeat(nik.length);
	// Semakin panjang, semakin banyak konteks yang boleh disisakan.
	const [kepala, ekor] =
		nik.length >= 12
			? [4, 4]
			: nik.length >= 8
				? [3, 3]
				: nik.length >= 5
					? [2, 2]
					: [1, 1];
	return `${nik.slice(0, kepala)}${"•".repeat(nik.length - kepala - ekor)}${nik.slice(-ekor)}`;
}

/** Age in whole years from an ISO YYYY-MM-DD date, or null if unparseable. */
export function umur(tglLahir: string, now: Date): number | null {
	const d = new Date(tglLahir);
	if (Number.isNaN(d.getTime())) return null;
	let age = now.getFullYear() - d.getFullYear();
	const m = now.getMonth() - d.getMonth();
	if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
	return age;
}
