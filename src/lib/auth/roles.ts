import type { AccountStatus, Role } from "@/lib/auth";

/**
 * Pengurus = anyone who can see the full register (§4 access matrix).
 *
 * `rw` SENGAJA tidak ikut di sini — lihat `bolehLihatDataWarga` di
 * `lib/tenant/rw.ts`: pengurus RW boleh MELIHAT register warga, tapi tidak
 * boleh memutuskan pendaftar atau mengubah peran (PRD §4). Menambahkannya ke
 * daftar ini akan diam-diam memberi kewenangan tulis itu.
 */
export const PENGURUS: Role[] = ["sekretaris", "ketua", "superadmin"];

/**
 * Boleh MENGELOLA dokumen bersama (§ dokumen = berkas lintas RT).
 *
 * Berbeda dari `PENGURUS`, `rw` IKUT di sini. Dokumen bukan register warga:
 * tidak ada data pribadi yang bisa disalahgunakan, dan justru pengurus RW yang
 * paling perlu mengurus berkas tingkat RW. Udi, 2026-09-28: "itu dokumen shared
 * dokumen. semua pengurus boleh manage. upload delete edit. termasuk ketua
 * RW/RT."
 *
 * Sengaja fungsi terpisah sehingga penambahan `rw` di sini TIDAK membuka
 * kewenangan setujui-pendaftar / ubah-peran yang dilarang PRD §4.
 */
export function bolehKelolaDokumenEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return (isPengurus(role) || role === "rw") && status === "aktif";
}

/**
 * Boleh MENGELOLA kegiatan donasi RT (buka, ubah, tutup, verifikasi kontribusi).
 *
 * `rw` TIDAK ikut. Udi, 2026-10-01: "rw ngga bisa manage donasi tiap RT bro itu
 * privasi per rt". Ini MEMBATALKAN keputusan 2026-09-30 ("ketua RW HARUS bisa
 * buka/tutup + kelola donasi") yang dulu memasukkan `rw` ke sini: kegiatan
 * donasi RT ternyata dianggap milik RT, bukan wilayah.
 *
 * Kegiatan donasi TINGKAT RW tetap ada, tapi berdiri sendiri (tab global,
 * PRD terpisah) dan tidak memberi `rw` hak atas baris milik RT.
 *
 * TETAP fungsi terpisah — JANGAN menambah `rw` ke `PENGURUS`. Daftar itu
 * dipakai bersama `bolehApproveEfektif` dan pengelola akun, dan menambah `rw`
 * di sana akan diam-diam memberinya kewenangan menyetujui pendaftar serta
 * mengubah peran — dua hal yang dilarang PRD §4.
 *
 * `status` wajib `aktif`: pengurus RW yang belum disetujui belum berhak apa pun
 * (aturan peran-efektif berlaku utuh, PRD §3).
 */
export function bolehKelolaDonasiEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return isPengurus(role) && status === "aktif";
}

/**
 * Boleh mengelola KEGIATAN DONASI MILIK RW SENDIRI (bukan donasi RT).
 *
 * Cakupannya hanya baris ber-`id_rt` = `rw:<kode wilayah>` miliknya; donasi RT
 * tetap privat per RT (keputusan Udi 2026-10-01). Wajib `aktif`, sama seperti
 * aturan peran-efektif.
 */
export function bolehKelolaDonasiRw(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return role === "rw" && status === "aktif";
}

export function isPengurus(role: Role | undefined): boolean {
	return !!role && PENGURUS.includes(role);
}

/**
 * Boleh menyetujui registrasi warga & menerbitkan nomor surat.
 *
 * Sengaja lebih sempit dari `isPengurus`: approval registrasi mengikat sebuah
 * akun ke satu KK, dan penerbitan nomor surat membawa nama RT keluar. Keduanya
 * tanggung jawab Ketua (Sekretaris ikut karena Ketua sering tidak di tempat —
 * itu justru masalah yang mau dipecahkan). Peran lain tetap bisa melihat
 * antrean, tidak bisa memutuskan.
 */
export const BOLEH_APPROVE: Role[] = ["ketua", "sekretaris", "superadmin"];

export function bolehApprove(role: Role | undefined): boolean {
	return !!role && BOLEH_APPROVE.includes(role);
}

/**
 * Kewenangan pengurus hanya hidup untuk akun yang SUDAH disetujui.
 *
 * Akun `pending`/`ditolak` tetap membawa perannya di sheet (ketua yang baru
 * mendaftar tetap `role: ketua`), tapi belum berhak apa pun. Sebelum ini tidak
 * ada satu pun route data yang memeriksa `status` — jadi pendaftar ber-role
 * ketua bisa membaca seluruh register RT-nya, dan ikut memutuskan registrasi
 * orang lain. `status` diambil dari `auth()` (token di-refresh dari Sheets
 * tiap request, jadi tidak basi).
 *
 * Untuk kewenangan SELALU pakai fungsi ini, bukan `isPengurus` mentah —
 * `isPengurus` tinggal untuk "peran ini siapa", bukan "boleh apa".
 */
export function pengurusEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return isPengurus(role) && status === "aktif";
}

export function bolehApproveEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return bolehApprove(role) && status === "aktif";
}

/**
 * Boleh membuka halaman Manajemen Akun RT-nya (§5.2).
 *
 * Peran yang sama dengan BOLEH_APPROVE, tapi nama berbeda karena yang dijaga
 * di sini bukan sekadar "memutuskan pendaftar": halaman /akun juga memuat
 * daftar akun RT. Menyatukan namanya membuat aturan field per aktor (lihat
 * `users/route.ts`) gampang terlupa saat guard disalin.
 */
export const BOLEH_KELOLA_AKUN: Role[] = ["ketua", "sekretaris", "superadmin"];

export function bolehKelolaAkun(role: Role | undefined): boolean {
	return !!role && BOLEH_KELOLA_AKUN.includes(role);
}

export function bolehKelolaAkunEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return bolehKelolaAkun(role) && status === "aktif";
}

/**
 * Boleh MELIHAT daftar akun (PRD Role RW §5.1/§5.3).
 *
 * Dipisah dari `bolehKelolaAkunEfektif` dengan sengaja, dan pemisahan ini yang
 * menegakkan "RW lihat saja". Guard lama dipakai TIGA handler sekaligus
 * (`GET`, `PATCH`, `DELETE` di `users/route.ts`): menambahkan `rw` ke
 * `BOLEH_KELOLA_AKUN` supaya GET terbuka akan ikut membuka PATCH dan DELETE —
 * RW bisa menyetujui akun, mengubah peran, dan menghapus akun. Tombol yang
 * dihilangkan di UI tak menolong; server yang menentukan.
 *
 * Kegagalan bentuk itu sudah pernah terjadi di repo ini (`PATCH
 * /api/v1/registrasi`), jadi di sini izin lihat diberi NAMA SENDIRI.
 *
 * `rw` ikut karena pengawas wilayah berhak melihat akun RT anggotanya.
 * Bukan pengurus RT: kewenangan mutasinya nol.
 */
export const BOLEH_LIHAT_AKUN: Role[] = [...BOLEH_KELOLA_AKUN, "rw"];

export function bolehLihatAkun(role: Role | undefined): boolean {
	return !!role && BOLEH_LIHAT_AKUN.includes(role);
}

export function bolehLihatAkunEfektif(
	role: Role | undefined,
	status: AccountStatus | undefined,
): boolean {
	return bolehLihatAkun(role) && status === "aktif";
}

/**
 * Jangkauan aktor harus TERDEFINISI sebelum menyentuh data lintas-akun.
 *
 * Pengelola aplikasi (superadmin tanpa `id_rt`) memang melihat semua RT.
 * Peran lain WAJIB ber-`id_rt`: tanpa itu `!idRt` di pemanggil
 * (`dalamJangkauan`, `listRegistrasiPending`, badge pending-count) terbaca
 * sebagai "lihat semua" — Ketua yang id_rt-nya kosong (diangkat superadmin
 * tanpa memilih RT) melihat dan MEMUTUSKAN akun lintas RT.
 *
 * Sengaja terpisah dari `bolehKelolaAkunEfektif`: yang itu soal peran+status
 * (siapa), yang ini soal cakupan data (sejauh mana). Dua kekurangan berbeda
 * dengan perbaikan berbeda — menggabungkannya membuat pesan errornya menyesatkan.
 */
export function jangkauanSah(
	role: Role | undefined,
	idRt: string | null | undefined,
): boolean {
	return role === "superadmin" || !!idRt;
}

/**
 * Seperti `jangkauanSah`, TAPI mengakui `rw` yang `id_rt`-nya kosong.
 *
 * `rw` pengawas WILAYAH: wilayahnya dibaca dari env (`lib/tenant/rw.ts` —
 * `rwAkunSesi`), jadi `id_rt` kosong itu KEADAAN NORMAL, bukan tanda "cakupan
 * belum ditentukan". Memakai `jangkauanSah` untuk `rw` menolak SETIAP akun RW
 * tanpa `id_rt` dengan 403 `RT_BELUM_DIPILIH` — sebelum
 * `bolehKelolaDonasiEfektif` sempat jalan (laporan Udi 1 Okt: "gagal memuat
 * donasi di akun rw"; akun uji `contoh.rw@uji.local` dan `rw.01@uji.local`
 * dua-duanya ber-`id_rt` kosong).
 *
 * Sengaja fungsi TERPISAH, bukan melonggarkan `jangkauanSah`: `users`,
 * `registrasi`, dan `users/pending-count` memang harus tetap menolak `rw`
 * (PRD §4), dan menambal `jangkauanSah` diam-diam memberi `rw` kewenangan
 * menyetujui pendaftar.
 */
export function jangkauanSahWilayah(
	role: Role | undefined,
	idRt: string | null | undefined,
): boolean {
	if (role === "rw") return true;
	return jangkauanSah(role, idRt);
}

/**
 * Boleh masuk jalur AGREGAT lintas-RT ("Semua RT") — PRD Role RW §6.
 *
 * Sengaja PERAN EKSPLISIT, bukan "`id_rt` kosong". Resolver tenant dulu
 * menyimpulkan "tanpa `id_rt` = pengelola aplikasi", dan kesimpulan itu benar
 * hanya selama superadmin satu-satunya peran tanpa RT. `rw` mematahkannya:
 * ia juga tak punya `id_rt`, jadi jalur agregat membukanya ke SEMUA RT —
 * tanpa satu pun penyaring `rw` (PRD §2). Aturan penggantinya: peran yang
 * menentukan, bukan ketiadaan `id_rt`.
 *
 * Fail-closed: peran tak terbaca BUKAN pengelola aplikasi.
 *
 * Menerima `string` (bukan hanya `Role`) karena pemanggilnya membaca peran
 * dari sesi/resolver yang tipenya lebih longgar; perbandingannya tetap persis,
 * jadi melebar-kan tipe tidak melebarkan izin.
 */
export function bolehAgregatSemuaRt(
	role: Role | string | null | undefined,
): boolean {
	return role === "superadmin";
}

/**
 * Peran yang bisa DIPEROLEH dari pengurus RT (sumbu peran).
 *
 * `warga <-> sekretaris`. Mengangkat Ketua lewat pengelola aplikasi: satu Ketua
 * per RT (§5.1), dan Ketua yang bisa membuat Ketua kedua tak bisa dibatalkan
 * dari dalam RT.
 */
export const PERAN_DAPAT_DISETEL: Role[] = ["warga", "sekretaris"];

/**
 * Peran yang boleh JADI TARGET pergantian peran oleh Ketua.
 *
 * `sekretaris` ikut, dan itu bukan kelonggaran: tanpa itu pengangkatan
 * Sekretaris oleh Ketua menjadi satu arah — Ketua bisa mengangkat, tak bisa
 * menurunkan, dan pemulihannya harus lewat superadmin.
 */
export const TARGET_UBAH_PERAN: Role[] = ["warga", "sekretaris"];

/**
 * Peran yang boleh dinonaktifkan/dihapus pengurus RT (sumbu status).
 *
 * `warga` SAJA. Instruksi Udi: "menonaktifkan dan hapus warganya". Akun
 * pengurus tetap milik superadmin — Ketua yang membekukan Sekretarisnya
 * sendiri meninggalkan RT tanpa pengurus, dan tak ada jalur pemulihan dari
 * dalam RT. Peran di sini dibaca dari TARGET (di sheet), bukan dari sesi.
 */
export const TARGET_DAPAT_DIBEKUKAN: Role[] = ["warga"];

/** Ketua boleh mengubah peran warga RT-nya. Sekretaris tidak. */
export function bolehUbahPeran(role: Role | undefined): boolean {
	return role === "ketua";
}

export function targetUbahPeranSah(targetRole: Role | undefined): boolean {
	return !!targetRole && TARGET_UBAH_PERAN.includes(targetRole);
}

export function targetDapatDibekukan(targetRole: Role | undefined): boolean {
	return !!targetRole && TARGET_DAPAT_DIBEKUKAN.includes(targetRole);
}

/**
 * Transisi status yang sah untuk PENGURUS RT (superadmin bebas).
 *
 * Dibuat tabel, bukan rantai `if`: aturan ini bakal dibaca tiap kali ada status
 * baru, dan rantai kondisi mudah tertinggal satu cabang. `ditolak` sengaja
 * hanya dari `pending` — memakainya untuk membekukan warga yang sudah aktif
 * membuat dia melihat "pendaftaranmu ditolak", pesan yang salah dan bikin dia
 * mendaftar ulang.
 */
const TRANSISI_PENGURUS: Record<AccountStatus, AccountStatus[]> = {
	pending: ["aktif", "ditolak"],
	aktif: ["nonaktif"],
	nonaktif: ["aktif"],
	ditolak: [],
};

export function transisiStatusSah(
	dari: AccountStatus | undefined,
	ke: AccountStatus | undefined,
): boolean {
	if (!dari || !ke) return false;
	return (TRANSISI_PENGURUS[dari] ?? []).includes(ke);
}

/**
 * Boleh melihat REKAP GABUNGAN semua RT (buku kas RW).
 *
 * Scope-nya setara superadmin, tapi perannya berbeda: `rw` adalah pengurus
 * Rukun Warga — ia mengurus wilayah lintas-RT, bukan aplikasinya. Karena itu
 * ia TIDAK ikut `PENGURUS` (tak mengelola akun, tak menyetujui pendaftar RT
 * mana pun) dan tak punya `id_rt` sama sekali: RT-nya adalah SEMUA RT.
 *
 * Tanpa `id_rt`, rute yang memakai `!idRt` sebagai penanda "lihat semua"
 * (`dalamJangkauan`, `withViewTenant`) memperlakukannya sebagai superadmin —
 * di jalur org-wide itu kebetulan benar, tapi jangan disandarkan: `rw` tak
 * boleh mewarisi kewenangan TULIS yang menempel pada peran superadmin. Rute
 * tulis tetap memakai `pengurusEfektif`/`superadmin` eksplisit.
 */
export function bolehLihatKasRw(role: Role | undefined): boolean {
	return role === "rw" || role === "superadmin";
}

/**
 * Peran yang boleh memakai fitur per-WARGA (surat saya, ajukan surat, cetak,
 * pengaturan AI pribadi).
 *
 * `rw` DITOLAK. Bukan karena berbahaya, tapi karena tak punya `id_rt` sama
 * sekali: rute-rute itu menyelesaikan RT dari sesi, dan tanpa RT mereka
 * melempar → 500. Menyembunyikan menunya tak cukup — URL bisa diketik, dan
 * route API bisa dipanggil langsung; guard harus ada di route.
 *
 * Pengurus RW mengurus rekap lintas-RT, bukan surat atau data keluarga RT mana
 * pun. Fitur yang benar-benar butuh "RT milik sesi" bukan untuknya.
 */
export function bolehFiturWarga(role: Role | undefined): boolean {
	// Fail-closed bila peran tak terbaca: ini predikat otorisasi, dan
	// "peran kosong" bukan alasan untuk meloloskan siapa pun.
	return role != null && role !== "rw";
}

/**
 * Boleh mengajukan surat SENDIRI (`/surat/saya`). HANYA warga.
 *
 * Udi 2026-09-28: "pengurus ngga usah ada fitur ajukan surat, pengurus hanya
 * manage surat. approve dll".
 *
 * JANGAN pakai `bolehFiturWarga` untuk gerbang ini — predikat itu hanya
 * mengecualikan `rw`, sehingga ketua/sekretaris/superadmin justru LOLOS,
 * kebalikan dari yang dimau. Perhatikan juga `pengurusEfektif` tidak dipakai:
 * itu bergantung `status`, sedangkan menunya sendiri digerakkan `pengurusEfektif`
 * di layout. Di sini kita butuh peran murni, supaya menu dan gerbang tidak
 * pernah berbeda pendapat.
 */
export function bolehSuratSaya(role: Role | undefined): boolean {
	return bolehFiturWarga(role) && !isPengurus(role);
}
