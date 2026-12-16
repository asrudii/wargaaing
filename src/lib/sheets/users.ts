import { cached, invalidate } from "@/lib/cache";
import {
	append,
	deleteRows,
	findBy,
	getAll,
	pastikanKolom,
	type Row,
	updateBy,
} from "@/lib/sheets/repo";
import { runWithRegistry } from "@/lib/tenant/registry";

/**
 * users sheet (§6.3). email is PK.
 *
 * Multi-tenant: tabel ini GLOBAL (ikut spreadsheet registry), bukan per-RT.
 * Alasannya urutan: RT sebuah akun baru diketahui SETELAH barisnya dibaca, dan
 * pembacaan itu terjadi di callback login sebelum tenant ditentukan. Karena itu
 * setiap akses di berkas ini dibungkus runWithRegistry.
 */
export type Role = "warga" | "sekretaris" | "ketua" | "rw" | "superadmin";

/**
 * Account lifecycle. New logins start `pending` — no access until approved.
 *
 * `nonaktif` = dibekukan pengurus RT (bukan pendaftar yang ditolak): akunnya
 * sudah pernah aktif, aksesnya dicabut sekarang, dan pengurus bisa
 * mengaktifkannya lagi. Pesannya beda dari `ditolak` dan itu penting —
 * "pendaftaranmu ditolak" salah untuk warga yang cuma dinonaktifkan.
 */
export type UserStatus = "pending" | "aktif" | "nonaktif" | "ditolak";

export type User = {
	email: string;
	nama: string;
	/** Username unik untuk masuk (huruf kecil). Kosong = akun Google saja. */
	username: string;
	role: Role;
	status: UserStatus;
	idKeluargaTerkait: string | null;
	/** RT pemilik akun (multi-tenant). null = belum terhubung ke RT. */
	idRt: string | null;
	isAktif: boolean;
	/** Klaim identitas yang diisi warga saat registrasi (belum tentu benar). */
	noKkKlaim: string;
	nikKlaim: string;
	namaKlaim: string;
	noHp: string;
	dibuatPada: string;
	diperbaruiPada: string;
};

const TAB = "users";

/**
 * Kolom yang WAJIB ada di tab `users`.
 *
 * Registry produksi punya 14 kolom, staging hanya 9 — dan yang hilang justru
 * `no_kk_klaim`, `nik_klaim`, `nama_klaim`, `no_hp`, `id_rt`. `append()` membuang
 * kunci tanpa kolom TANPA error, jadi di staging setiap pendaftar kehilangan RT
 * dan seluruh klaim identitasnya dalam diam: Ketua RT tak punya bahan untuk
 * memutuskan, dan `perluLengkapiData()` mengembalikan warga yang sudah mengisi
 * form ke halaman form terus-menerus.
 *
 * `pastikanKolom` menambahkannya sendiri, jadi tidak ada langkah manual.
 */
export const USERS_KOLOM = [
	"email",
	"nama",
	"username",
	"role",
	"id_keluarga_terkait",
	"is_aktif",
	"status",
	"no_kk_klaim",
	"nik_klaim",
	"nama_klaim",
	"no_hp",
	"kata_sandi_hash",
	"diperbarui_oleh",
	"dibuat_pada",
	"diperbarui_pada",
	"id_rt",
];

/**
 * Pastikan tab `users` punya semua kolom di atas (menambah yang kurang saja).
 * Dipanggil sebelum tiap tulis/ubah baris akun.
 */
async function pastikanKolomUsers(): Promise<void> {
	await runWithRegistry(() => pastikanKolom(TAB, USERS_KOLOM));
}

export function toUser(row: Record<string, string>): User {
	// Back-compat: rows written before `status` existed use is_aktif as truth.
	const isAktif = row.is_aktif === "TRUE" || row.is_aktif === "true";
	const status = (row.status as UserStatus) || (isAktif ? "aktif" : "pending");
	return {
		email: row.email.toLowerCase(),
		nama: row.nama ?? "",
		username: (row.username ?? "").toLowerCase(),
		role: (row.role as Role) || "warga",
		status,
		idKeluargaTerkait: row.id_keluarga_terkait || null,
		idRt: row.id_rt || null,
		isAktif,
		noKkKlaim: row.no_kk_klaim ?? "",
		nikKlaim: row.nik_klaim ?? "",
		namaKlaim: row.nama_klaim ?? "",
		noHp: row.no_hp ?? "",
		dibuatPada: row.dibuat_pada ?? "",
		diperbaruiPada: row.diperbarui_pada ?? "",
	};
}

/** All users, cache-served. */
export async function listUsers(): Promise<User[]> {
	const rows = await runWithRegistry(() => cached(TAB, () => getAll(TAB)));
	return rows.filter((r) => r.email).map(toUser);
}

/**
 * All users, cache bypassed.
 *
 * Dipakai respons mutasi (tambah/ubah/hapus akun). Di Vercel tiap instance
 * serverless punya cache modul sendiri, jadi membatalkan cache di instance yang
 * menangani DELETE tidak menolong refetch yang mendarat di instance lain — ia
 * masih menyajikan snapshot 60 detik dan baris yang sudah dihapus tetap tampil
 * sampai halaman di-reload manual.
 */
export async function listUsersFresh(): Promise<User[]> {
	invalidate(TAB);
	const rows = await runWithRegistry(() => getAll(TAB));
	return rows.filter((r) => r.email).map(toUser);
}

/** Lookup by email (case-insensitive), any status. null if absent. */
export async function getRawByEmail(email: string): Promise<User | null> {
	const users = await listUsers();
	return users.find((u) => u.email === email.toLowerCase()) ?? null;
}

/**
 * Lookup by email, cache BYPASSED.
 *
 * Dipakai gerbang identitas (`perluLengkapiDataUntuk`). Cache 60 s hidup PER
 * INSTANCE serverless: klaim yang baru disimpan membatalkan cache di instance
 * yang menangani PUT, tapi render layout bisa mendarat di instance lain yang
 * masih memegang snapshot lama — gerbang melihat `id_rt` kosong lalu memantulkan
 * warga yang SUDAH berhasil kembali ke /lengkapi. Warga mentok di halaman itu
 * walau kirimannya sukses (bug 20 Sep).
 */
export async function getRawByEmailFresh(email: string): Promise<User | null> {
	const users = await listUsersFresh();
	return users.find((u) => u.email === email.toLowerCase()) ?? null;
}

/**
 * Active-only lookup — kept for callers that only care about live accounts.
 * null if absent OR not active (pending/rejected/disabled).
 */
export async function getByEmail(email: string): Promise<User | null> {
	const u = await getRawByEmail(email);
	return u && u.status === "aktif" ? u : null;
}

/**
 * Baris MENTAH (tanpa cache) untuk satu email — termasuk `kata_sandi_hash`.
 *
 * `listUsers()` disajikan cache 60 detik. Jalan login TIDAK boleh memakainya:
 * warga yang baru mendaftar lalu langsung masuk akan ditolak selama satu menit,
 * dan pemeriksaan username ganda akan meloloskan dua orang ke username yang
 * sama. `findBy` membaca langsung ke Sheets.
 */
export async function getRawFresh(email: string): Promise<Row | null> {
	return runWithRegistry(() => findBy(TAB, "email", email.toLowerCase()));
}

/** Hash kata sandi untuk login; "" = akun ini tidak punya kata sandi. */
export async function getKataSandiHash(email: string): Promise<string> {
	return (await getRawFresh(email))?.kata_sandi_hash ?? "";
}

/**
 * Cari akun lewat username ATAU email. Dipakai form masuk (satu kolom).
 *
 * Membaca SEGAR: kalau memakai cache, warga yang baru daftar lalu langsung
 * masuk ditolak selama 60 detik dan akan menyimpulkan "daftarnya gagal".
 */
export async function cariAkunUntukMasuk(
	identitas: string,
): Promise<User | null> {
	const s = identitas.trim().toLowerCase();
	if (!s) return null;
	const semua = await listUsersFresh();
	return (
		semua.find((u) => u.email === s) ??
		semua.find((u) => u.username && u.username === s) ??
		null
	);
}

/**
 * Login dalam SATU pembacaan tab `users` — baris akun + hash kata sandinya.
 *
 * Sebelumnya `authorize()` memanggil `cariAkunUntukMasuk()` lalu
 * `getKataSandiHash()`: DUA pembacaan terpisah, ditambah satu lagi di callback
 * `jwt`. Kuota Sheets hanya 60 baca/menit untuk SELURUH aplikasi (bukan per
 * pengguna), jadi tiga baca per percobaan masuk memangkas jumlah login yang muat
 * sebelum kuota habis. Begitu habis, pembacaan gagal → `authorize()` melempar →
 * Auth.js melaporkannya sebagai `Configuration` → form menampilkan "kata sandi
 * salah" padahal sandinya BENAR (temuan 20 Sep: 6 dari 60 login beruntun gagal
 * begitu, masing-masing ~10 s).
 *
 * Di sini barisnya dibaca sekali dan hash diambil dari baris yang sama. Baris
 * mentahnya ikut dikembalikan supaya callback `jwt` tak perlu membaca ulang.
 */
export async function cariAkunLengkapUntukMasuk(
	identitas: string,
): Promise<{ user: User; kataSandiHash: string } | null> {
	const s = identitas.trim().toLowerCase();
	if (!s) return null;
	invalidate(TAB);
	const rows = await runWithRegistry(() => getAll(TAB));
	const cocok =
		rows.find((r) => (r.email ?? "").toLowerCase() === s) ??
		rows.find((r) => r.email && (r.username ?? "").toLowerCase() === s);
	if (!cocok) return null;
	return { user: toUser(cocok), kataSandiHash: cocok.kata_sandi_hash ?? "" };
}

/**
 * Daftar akun lokal (username + email + kata sandi).
 *
 * Akun Google saja tidak punya baris di sini sampai ia masuk pertama kali —
 * `createPendingUser` yang membuatnya. Kalau baris sudah ada, akun itu diberi
 * kata sandi + username (jalur warga yang dulu masuk lewat Google lalu ingin
 * bisa masuk tanpa Google).
 *
 * `role`/`status` baris lama TIDAK diubah: yang sudah aktif tetap aktif, dan
 * yang belum pernah diputuskan tetap `pending` menunggu Ketua RT.
 */
export async function daftarAkunLokal(input: {
	nama: string;
	username: string;
	email: string;
	kataSandiHash: string;
}): Promise<User> {
	const email = input.email.toLowerCase();
	const username = input.username.toLowerCase();
	const now = new Date().toISOString();
	const ada = await listUsersFresh();

	const bentrok = ada.find((u) => u.username === username && u.email !== email);
	if (bentrok) throw new UsernameDipakaiError();

	await pastikanKolomUsers();
	// Klaim identitas (KK/NIK/HP) TIDAK diisi di sini: form /daftar hanya bikin
	// akun. Isinya dikirim warga di /lengkapi — langkah berikutnya yang memang
	// punya RT + nama sesuai KTP, dan di sanalah Ketua RT butuh bahan itu.
	const patch: Record<string, string> = {
		username,
		kata_sandi_hash: input.kataSandiHash,
		diperbarui_pada: now,
	};

	const lama = ada.find((u) => u.email === email);
	if (lama) {
		const merged = await runWithRegistry(() =>
			updateBy(TAB, "email", email, {
				...patch,
				// Nama hanya diisi kalau barisnya masih kosong (baris dari Google
				// sudah punya nama asli dari profil; jangan ditimpa ketikan form).
				...(lama.nama ? {} : { nama: input.nama }),
			}),
		);
		runWithRegistry(() => invalidate(TAB));
		return toUser(merged);
	}

	await runWithRegistry(() =>
		append(TAB, {
			email,
			nama: input.nama,
			username,
			kata_sandi_hash: input.kataSandiHash,
			role: "warga",
			status: "pending",
			id_keluarga_terkait: "",
			is_aktif: "FALSE",
			no_kk_klaim: "",
			nik_klaim: "",
			nama_klaim: "",
			no_hp: "",
			dibuat_pada: now,
			diperbarui_pada: now,
		}),
	);
	runWithRegistry(() => invalidate(TAB));
	return {
		email,
		nama: input.nama,
		username,
		role: "warga",
		status: "pending",
		idKeluargaTerkait: null,
		idRt: null,
		isAktif: false,
		noKkKlaim: "",
		nikKlaim: "",
		namaKlaim: "",
		noHp: "",
		dibuatPada: now,
		diperbaruiPada: now,
	};
}

/**
 * Buat akun BARU oleh pengelola aplikasi (superadmin), bukan lewat jalur
 * pendaftaran mandiri.
 *
 * Beda dengan `daftarAkunLokal()` dalam tiga hal yang disengaja:
 *
 * 1. Status langsung `aktif`. Akun yang dibuat pengurus tidak perlu melewati
 *    antrean persetujuan — yang membuatnya sudah pengurus.
 * 2. `role` dan `id_rt` bisa ditetapkan sekaligus. Lewat jalur mandiri,
 *    keduanya selalu `warga`/kosong dan hanya berubah saat approval.
 * 3. Hash sandi awal dipakai apa adanya (pemanggil yang meng-hash).
 *
 * Menolak email yang sudah ada: `daftarAkunLokal()` sengaja MENIMPA baris lama
 * (jalur "akun Google ingin punya sandi"), dan perilaku itu salah di sini —
 * superadmin yang salah ketik email akan menimpa akun warga yang sudah aktif,
 * termasuk mengubah perannya. Lebih baik gagal.
 */
export async function buatAkunBaru(input: {
	email: string;
	nama: string;
	username: string;
	kataSandiHash: string;
	role: Role;
	idRt: string | null;
	actorEmail: string;
}): Promise<User> {
	const email = input.email.toLowerCase();
	const username = input.username.toLowerCase();
	const now = new Date().toISOString();
	const ada = await listUsersFresh();

	if (ada.some((u) => u.email === email)) throw new EmailDipakaiError();
	if (ada.some((u) => u.username === username))
		throw new UsernameDipakaiError();

	await pastikanKolomUsers();
	await runWithRegistry(() =>
		append(TAB, {
			email,
			nama: input.nama,
			username,
			kata_sandi_hash: input.kataSandiHash,
			role: input.role,
			status: "aktif",
			id_keluarga_terkait: "",
			is_aktif: "TRUE",
			no_kk_klaim: "",
			nik_klaim: "",
			nama_klaim: "",
			no_hp: "",
			diperbarui_oleh: input.actorEmail,
			dibuat_pada: now,
			diperbarui_pada: now,
			id_rt: input.idRt ?? "",
		}),
	);
	runWithRegistry(() => invalidate(TAB));
	return {
		email,
		nama: input.nama,
		username,
		role: input.role,
		status: "aktif",
		idKeluargaTerkait: null,
		idRt: input.idRt,
		isAktif: true,
		noKkKlaim: "",
		nikKlaim: "",
		namaKlaim: "",
		noHp: "",
		dibuatPada: now,
		diperbaruiPada: now,
	};
}

/** Email sudah dipakai akun lain. Ditangkap route → 409, bukan 500. */
export class EmailDipakaiError extends Error {
	constructor() {
		super("Email sudah dipakai akun lain.");
	}
}

/**
 * Tulis hash kata sandi baru untuk satu akun.
 *
 * `diperbarui_oleh` diisi email PEMILIK akun, bukan pengurus: penggantian
 * sandi adalah tindakan pemiliknya sendiri, dan kolom itu dipakai untuk menelusuri
 * siapa terakhir mengubah baris.
 */
export async function setKataSandi(
	email: string,
	kataSandiHash: string,
): Promise<User> {
	const now = new Date().toISOString();
	await pastikanKolomUsers();
	const merged = await runWithRegistry(() =>
		updateBy(TAB, "email", email.toLowerCase(), {
			kata_sandi_hash: kataSandiHash,
			diperbarui_oleh: email.toLowerCase(),
			diperbarui_pada: now,
		}),
	);
	runWithRegistry(() => invalidate(TAB));
	return toUser(merged);
}

/** Username sudah dipakai akun lain. Ditangkap route → 409, bukan 500. */
export class UsernameDipakaiError extends Error {
	constructor() {
		super("Username sudah dipakai. Pilih yang lain.");
	}
}

/** Username sudah dipakai akun lain? (`kecualiEmail` = akun yang sedang diubah) */
export async function usernameDipakai(
	username: string,
	kecualiEmail = "",
): Promise<boolean> {
	const u = (username ?? "").trim().toLowerCase();
	if (!u) return false;
	return (await listUsersFresh()).some(
		(x) => x.username === u && x.email !== kecualiEmail.toLowerCase(),
	);
}

/**
 * Register a new login as a pending account (§6.3 — no self-service access).
 * Idempotent: returns the existing row if one already exists.
 */
export async function createPendingUser(
	email: string,
	nama: string,
): Promise<User> {
	// Fresh, NOT getRawByEmail: that one reads the 60 s snapshot cache, so two
	// logins inside the TTL both see "absent" and both append — the duplicate
	// rows this function is supposed to prevent (13 Sep: 3 rows for one email
	// within 1.6 s). Same reasoning as the edit-form 409 fix (§8).
	const existing = (await listUsersFresh()).find(
		(u) => u.email === email.toLowerCase(),
	);
	if (existing) return existing;
	const now = new Date().toISOString();
	await pastikanKolomUsers();
	await runWithRegistry(() =>
		append(TAB, {
			email: email.toLowerCase(),
			nama,
			role: "warga",
			id_keluarga_terkait: "",
			is_aktif: "FALSE",
			status: "pending",
			no_kk_klaim: "",
			nik_klaim: "",
			nama_klaim: "",
			no_hp: "",
			dibuat_pada: now,
			diperbarui_pada: now,
		}),
	);
	runWithRegistry(() => invalidate(TAB));
	return {
		email: email.toLowerCase(),
		nama,
		username: "",
		role: "warga",
		status: "pending",
		idKeluargaTerkait: null,
		idRt: null,
		isAktif: false,
		noKkKlaim: "",
		nikKlaim: "",
		namaKlaim: "",
		noHp: "",
		dibuatPada: now,
		diperbaruiPada: now,
	};
}

/**
 * Warga mengklaim identitasnya sendiri (No. KK + NIK) saat registrasi.
 * Klaim TIDAK memberi akses apa pun — hanya bahan yang dibaca Ketua RT saat
 * memutuskan approve. Yang mengikat akun ke keluarga adalah `id_keluarga_terkait`,
 * dan itu hanya ditulis server saat approval (§6.3).
 */
export async function setKlaimIdentitas(
	email: string,
	klaim: {
		noKk: string;
		nik: string;
		nama: string;
		noHp: string;
		idRt: string;
	},
): Promise<User> {
	await pastikanKolomUsers();
	const merged = await runWithRegistry(() =>
		updateBy(TAB, "email", email.toLowerCase(), {
			no_kk_klaim: klaim.noKk,
			nik_klaim: klaim.nik,
			nama_klaim: klaim.nama,
			no_hp: klaim.noHp,
			id_rt: klaim.idRt,
			diperbarui_pada: new Date().toISOString(),
		}),
	);
	runWithRegistry(() => invalidate(TAB));
	return toUser(merged);
}

/**
 * Superadmin sets a user's status/role (§6.3). status "aktif" flips is_aktif
 * TRUE; anything else FALSE. Addressed by email (PK); no optimistic lock —
 * single-superadmin, low-contention.
 */
export async function setUserAccount(
	email: string,
	patch: {
		role?: Role;
		status?: UserStatus;
		idKeluargaTerkait?: string;
		idRt?: string;
	},
	actorEmail: string,
): Promise<User> {
	const now = new Date().toISOString();
	await pastikanKolomUsers();
	const write: Record<string, string> = {
		diperbarui_oleh: actorEmail,
		diperbarui_pada: now,
	};
	if (patch.role) write.role = patch.role;
	if (patch.status) {
		write.status = patch.status;
		write.is_aktif = patch.status === "aktif" ? "TRUE" : "FALSE";
	}
	if (patch.idKeluargaTerkait !== undefined)
		write.id_keluarga_terkait = patch.idKeluargaTerkait;
	if (patch.idRt !== undefined) write.id_rt = patch.idRt;
	const merged = await runWithRegistry(() =>
		updateBy(TAB, "email", email.toLowerCase(), write),
	);
	runWithRegistry(() => invalidate(TAB));
	return toUser(merged);
}

/**
 * Delete a user account row permanently.
 * The `users` tab is in the registry spreadsheet (global, not per-RT).
 */
export async function deleteUser(email: string): Promise<boolean> {
	const deleted = await runWithRegistry(() =>
		deleteRows(TAB, "email", email.toLowerCase()),
	);
	if (deleted > 0) runWithRegistry(() => invalidate(TAB));
	return deleted > 0;
}
