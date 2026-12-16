/**
 * Tipe bersama untuk layar Manajemen Akun.
 *
 * Dipisah ke berkas sendiri karena `users-manager.tsx` dan
 * `tambah-akun-dialog.tsx` saling membutuhkannya. Dulu `tambah-akun-dialog`
 * mengimpor tipe ini LANGSUNG dari `users-manager`, sementara `users-manager`
 * mengimpor komponen `TambahAkunDialog` — dua Client Component yang saling
 * mengimpor.
 *
 * Akibatnya nyata di produksi: bundel client jadi melingkar, salah satu
 * komponen ter-`undefined` saat render, dan React melempar
 *
 *   Minified React error #441 — "Functions cannot be passed directly to
 *   Client Components"
 *
 * Gejalanya di layar: `/akun` gagal dengan "This page couldn't load — A server
 * error occurred." Hanya muncul di build produksi; `next dev` tampil normal.
 *
 * Aturan: berkas tipe memang tanpa hook, TAPI jangan letakkan di berkas
 * komponen — impor `type` dari Client Component lain tetap menarik modulnya ke
 * dalam siklus.
 */

export type Role = "warga" | "sekretaris" | "ketua" | "rw" | "superadmin";

export type Status = "pending" | "aktif" | "nonaktif" | "ditolak";

export type AkunRingkas = {
	email: string;
	nama: string;
	role: Role;
	status: Status;
	idKeluargaTerkait: string | null;
	idRt: string | null;
	dibuatPada: string;
};

/** Pilihan RT untuk dialog Tambah Akun. */
export type RtPilihan = { id_rt: string; nama_rt: string };

/** Bentuk balasan `GET /api/v1/users`. */
export type Daftar = { users: AkunRingkas[]; rt: RtPilihan[] };
