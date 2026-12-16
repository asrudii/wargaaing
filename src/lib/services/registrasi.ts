import { invalidate } from "@/lib/cache";
import { getAll } from "@/lib/sheets/repo";
import { listUsers, setUserAccount, toUser } from "@/lib/sheets/users";
import { runWithRegistry } from "@/lib/tenant/registry";

export { listUsers };

/**
 * Registrasi akun warga.
 *
 * Perubahan arah produk: warga TIDAK perlu ada datanya di sistem dulu.
 * Klaim (No. KK, NIK, nama, HP) yang diisi warga adalah data yang warga
 * claim dirinya — pengurus yang memverifikasi secara manual, bukan sistem.
 * cocokkanKlaim() dihapus karena:
 * 1. Approval jadi ditolak server ketika data KK/NIK belum ada di sistem
 * 2. Tujuan produk: cukup approve dari pengurus, sistem tidak nge-cocokin
 * 3. id_keluarga_terkait tidak lagi di-set saat approval — bisa di-set
 *    nanti saat data warga sudah dimasukkan ke sistem
 */

export class KlaimTidakValidError extends Error {}

/**
 * Ketua RT menyetujui registrasi. Tidak mencocokkan klaim ke data sistem —
 * cukup pengurus yang menilai. id_keluarga_terkait tidak di-set di sini
 * (belum tentu ada datanya di sistem); bisa dihubungkan nanti.
 *
 * `role` sengaja TIDAK ditulis. Dulu baris ini `{ status: "aktif", role:
 * "warga" }` — dan itu demosi senyap: pengurus RT yang mendaftar (role sudah
 * `ketua`, status `pending`) turun jadi `warga` begitu pendaftarannya
 * disetujui, tanpa error dan tanpa jejak di UI. Guard route kini menjamin
 * target selalu `role: "warga"`, jadi penulisan role di sini tidak lagi
 * menyelamatkan apa pun — ia cuma jadi senjata.
 */
export async function setujuiRegistrasi(email: string, aktorEmail: string) {
	const u = (await listUsers()).find((x) => x.email === email.toLowerCase());
	if (!u) throw new KlaimTidakValidError("Akun tidak ditemukan.");
	return setUserAccount(email, { status: "aktif" }, aktorEmail);
}

/** Ketua RT menolak registrasi. Tidak menulis ikatan keluarga apa pun. */
export async function tolakRegistrasi(email: string, aktorEmail: string) {
	return setUserAccount(email, { status: "ditolak" }, aktorEmail);
}

/** Registrasi yang menunggu keputusan, data klaim apa adanya.
 *  idRtApprover: hanya tampilkan pendaftar yang mengklaim RT yang sama —
 *  Ketua/sekretaris RT 02 tidak boleh melihat (apalagi menyetujui) pendaftar
 *  RT lain. Superadmin mode (idRtApprover null) melihat semua. */
export async function listRegistrasiPending(idRtApprover?: string | null) {
	const pending = (await listUsers()).filter(
		(u) => u.status === "pending" && (!idRtApprover || u.idRt === idRtApprover),
	);
	return pending.map((u) => ({
		email: u.email,
		nama: u.nama,
		no_kk_klaim: u.noKkKlaim,
		nik_klaim: u.nikKlaim,
		nama_klaim: u.namaKlaim,
		no_hp: u.noHp,
		id_rt: u.idRt,
		dibuat_pada: u.dibuatPada,
	}));
}

/**
 * Antrean SEGAR untuk GET /api/v1/registrasi.
 *
 * Beda dengan `listRegistrasiPending` (yang lewat `cached("users")`, TTL 60 s)
 * dan dengan `listRegistrasiPendingFresh` (yang lebih dulu `invalidate("users")`
 * global).
 *
 * Kenapa perlu varian ketiga: setelah Ketua menyetujui seseorang, antrean harus
 * langsung bersih — bukan hanya di layar yang menyetujui, tapi juga saat halaman
 * dibuka ulang. `cached("users")` tinggal di memori SATU instance; di Vercel
 * permintaan berikutnya bisa mendarat di instance lain yang snapshot-nya masih
 * memuat pendaftar yang sudah disetujui, sehingga barisnya muncul lagi
 * (Udi 2026-10-20: "harus di refresh dulu", lalu muncul-hilang-muncul).
 *
 * Kenapa TIDAK memakai `invalidate("users")` seperti varian Fresh: membuang
 * cache global setiap kali halaman antrean dibuka akan memaksa semua pembacaan
 * users lain ikut menembak Sheets, dan kuota baca 60/menit itu justru alasan
 * cache ini ada. Di sini cukup membaca tab users langsung — satu pembacaan
 * Sheets per kunjungan halaman, tanpa merusak cache siapa pun.
 */
export async function listRegistrasiPendingSegar(idRtApprover?: string | null) {
	const rows = await runWithRegistry(() => getAll("users"));
	const pending = rows
		.filter((r) => r.email && r.status === "pending")
		.map(toUser);
	return pending
		.filter((u) => !idRtApprover || u.idRt === idRtApprover)
		.map((u) => ({
			email: u.email,
			nama: u.nama,
			no_kk_klaim: u.noKkKlaim,
			nik_klaim: u.nikKlaim,
			nama_klaim: u.namaKlaim,
			no_hp: u.noHp,
			id_rt: u.idRt,
			dibuat_pada: u.dibuatPada,
		}));
}

/**
 * Antrean segar — bypass cache 60s. Dipakai respons PATCH approval:
 * GET sesudahnya bisa mendarat di cache/instance yang masih memegang
 * snapshot lama, jadi baris yang barusan diputuskan "nyangkut" di UI
 * sampai TTL habis. Dengan mengembalikan daftar pasca-tulis langsung,
 * klien tinggal set hasilnya — tidak ada GET kedua yang bisa basi.
 */
export async function listRegistrasiPendingFresh(idRtApprover?: string | null) {
	await invalidate("users");
	// runWithRegistry WAJIB: tabel users tinggal di spreadsheet REGISTRY.
	// Tanpa ini, getAll jatuh ke activeTenant() (cookie selected_rt) dan
	// membaca spreadsheet RT, yang tidak punya tab "users" — permintaan
	// meledak 500 setelah approval sukses ditulis (laporan 12 Sep).
	const rows = await runWithRegistry(() => getAll("users"));
	const pending = rows
		.filter((r) => r.email && r.status === "pending")
		.map(toUser);
	return pending
		.filter((u) => !idRtApprover || u.idRt === idRtApprover)
		.map((u) => ({
			email: u.email,
			nama: u.nama,
			no_kk_klaim: u.noKkKlaim,
			nik_klaim: u.nikKlaim,
			nama_klaim: u.namaKlaim,
			no_hp: u.noHp,
			id_rt: u.idRt,
			dibuat_pada: u.dibuatPada,
		}));
}
