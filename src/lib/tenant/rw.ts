import type { AccountStatus, Role } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { ALL_SLUG, RW_SLUG } from "@/lib/tenant/active";
import type { Tenant } from "@/lib/tenant/context";
import { listTenants } from "@/lib/tenant/registry";

/**
 * Daftar `id_rt` yang berada dalam satu wilayah RW (§2 PRD Role RW).
 *
 * "RW" di eRTe bukan entitas: ia kolom string di registry. Jadi keanggotaan RW
 * = himpunan RT yang berbagi nilai `rw` yang sama.
 *
 * Nilai `rw` TIDAK BOLEH datang dari klien. Kalau datang dari `?rw=`, akun
 * RW 03 cukup mengirim `?rw=04` dan pagarnya hilang. Pemanggil menentukannya
 * dari akun yang login, dan fungsi ini hanya menerjemahkannya jadi daftar RT.
 *
 * Daftar kosong = tak ada yang boleh dibaca. Pemanggil WAJIB memperlakukannya
 * sebagai fail-closed (403/kosong), bukan "lihat semua".
 */
export async function idRtDalamRw(rw: string): Promise<string[]> {
	const nilai = rw.trim();
	if (!nilai) return [];
	return (await listTenants())
		.filter((t) => t.rw.trim() === nilai)
		.map((t) => t.idRt);
}

/**
 * Seluruh `id_rt` di registry — cakupan superadmin ("semua RW").
 *
 * Dipisah dari `idRtDalamRw` supaya perbedaan "semua RW" vs "satu RW" terbaca
 * di call-site, bukan tersembunyi di argumen kosong.
 */
export async function semuaIdRt(): Promise<string[]> {
	return (await listTenants()).map((t) => t.idRt);
}

/**
 * Boleh MELIHAT data warga (direktori warga/KK).
 *
 * `rw` masuk di sini meski BUKAN pengurus RT: ia pengawas wilayah, dan
 * melihat register warga lintas RT di wilayahnya adalah tugasnya. `rw` tetap
 * wajib berstatus `aktif` — aturan peran-efektif berlaku utuh (PRD §3).
 *
 * Peran lain memakai aturan pengurus yang sudah ada; `rw` TIDAK ditambahkan ke
 * `PENGURUS` karena itu akan memberinya kewenangan tulis (setujui pendaftar,
 * ubah peran) yang justru dilarang PRD §4.
 */
export function bolehLihatDataWarga(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	if (role === "rw") return status === "aktif";
	return pengurusEfektif(role, status);
}

/**
 * Cakupan RT untuk jalur agregat DATA WARGA.
 *
 * `rw` → RT di wilayahnya; `superadmin` → semua RT. Peran lain → daftar kosong
 * (fail-closed), dan pemanggil WAJIB memperlakukannya sebagai 403/kosong —
 * bukan "lihat semua".
 *
 * `slug` = pilihan dari switcher (`?rt=` atau cookie `selected_rt`). Ia hanya
 * MEMPERSEMPIT: nilainya disaring terhadap wilayah yang sudah sah, jadi `rw`
 * yang mengirim `?rt=05` (RT di RW lain) mendapat daftar kosong, bukan RT 05.
 * Ini yang membuat pemilih RT aman dipakai `rw` — switcher-nya sama dengan
 * superadmin, tapi daftarnya dari wilayah rw.
 *
 * Mengembalikan objek Tenant (bukan `id_rt`) karena `aggregateFlat` menerima
 * daftar tenant: dengan begitu jalur agregat hanya MEMBACA spreadsheet RT dalam
 * wilayah, bukan membaca semua lalu membuang. Daftar kosong = tak ada yang
 * boleh dibaca, dan itu terbaca di panjang array.
 *
 * Dipisah dari `cakupanIdRt` supaya maksud call-site terbaca: `cakupanIdRt`
 * dipakai jalur "semua modul", fungsi ini khusus warga/keluarga.
 */
export async function cakupanWarga(
	role: Role | undefined,
	rwAkun: string,
	slug = "",
): Promise<Tenant[]> {
	const semua = await listTenants();
	const wilayah =
		role === "superadmin"
			? semua
			: role === "rw"
				? semua.filter((t) => t.rw.trim() === rwAkun.trim())
				: [];
	// `_rw`/`_all`/kosong = seluruh wilayah (default rw). Slug lain = satu RT.
	if (!slug || slug === ALL_SLUG || slug === RW_SLUG) return wilayah;
	return wilayah.filter((t) => t.idRt === slug);
}

/**
 * `true` kalau akun `rw` ini punya wilayah sama sekali.
 *
 * Dipakai untuk memisahkan dua keadaan yang gampang tertukar:
 * - wilayah akun TIDAK terdefinisi → 403 `RW_TAK_TERDEFINISI` (salah konfigurasi)
 * - wilayah ada, tapi switcher memilih RT di luar wilayah → daftar kosong
 *
 * Keduanya menghasilkan `cakupan` kosong; hanya yang pertama yang salah.
 */
export async function rwPunyaWilayah(
	rwAkun: string,
): Promise<boolean> {
	const nilai = rwAkun.trim();
	if (!nilai) return false;
	const semua = await listTenants();
	return semua.some((t) => t.rw.trim() === nilai);
}

/**
 * Nilai `rw` milik sebuah sesi.
 *
 * SATU tempat, sengaja. Sebelumnya tiap route membaca `process.env.NEXT_PUBLIC_RW`
 * sendiri, dan begitu ada route kedua yang lupa, akun `rw` di route itu
 * cakupannya jadi kosong (fail-closed, tapi fiturnya mati) atau — lebih buruk —
 * jatuh ke "lihat semua".
 *
 * Sumber sementara = env build-time: baris akun di sheet `users` belum punya
 * kolom `rw` (PRD Role RW §8 no.1 — mengubah skema sheet produksi butuh izin
 * Udi). Satu deployment = satu RW, jadi env cukup.
 *
 * ponytail: naikkan ke kolom `rw` di baris akun saat satu deployment melayani
 * lebih dari satu RW — env tak bisa menyimpan dua nilai, dan saat itu tiba
 * setiap akun RW akan membaca RW yang sama.
 */
export function rwAkunSesi(_user: { role?: string }): string {
	return (process.env.NEXT_PUBLIC_RW ?? "").trim();
}

/**
 * Cakupan `id_rt` untuk sebuah sesi (PRD Role RW §7).
 *
 * Satu tempat, dipakai semua jalur yang perlu tahu "RW ini berisi RT apa saja".
 * Sengaja menerima PERAN, bukan sekadar nilai `rw`: superadmin dan `rw` sama-sama
 * tak punya `id_rt`, dan kalau pemanggil harus mengingat perbedaan itu sendiri,
 * cepat atau lambat ada yang lupa dan akun `rw` jatuh ke "lihat semua".
 *
 * Fail-closed: daftar kosong berarti tak ada yang boleh dibaca. Pemanggil WAJIB
 * memperlakukannya sebagai 403/kosong — jangan pernah sebagai "semua".
 */
export async function cakupanIdRt(
	role: string | undefined,
	rwAkun: string,
): Promise<string[]> {
	if (role === "superadmin") return semuaIdRt();
	return idRtDalamRw(rwAkun);
}
