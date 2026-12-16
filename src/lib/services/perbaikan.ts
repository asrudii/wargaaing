import { ulid } from "ulid";
import { invalidate } from "@/lib/cache";
import type { KeluargaCreateInput } from "@/lib/schemas/keluarga";
import {
	bacaTokenPerbaikan,
	type HasilToken,
} from "@/lib/services/perbaikan-token";
import { STATUS } from "@/lib/services/status";
import { appendRows, deleteRows, getAll, updateBy } from "@/lib/sheets/repo";
import { runWithTenant, type Tenant } from "@/lib/tenant/context";
import { findTenant } from "@/lib/tenant/registry";

/**
 * Perbaikan data KK oleh warga lewat tautan (laporan 12 Sep, alur #5).
 *
 * Pengurus menekan "Minta Perbaikan" → KK berstatus PERLU PERBAIKAN + catatan
 * → tautan bertanda tangan dikirim ke warga → warga memperbaiki datanya tanpa
 * akun → status kembali MENUNGGU VERIFIKASI dan masuk antrean lagi.
 *
 * Otorisasi = kepemilikan tautan (lihat perbaikan-token.ts). Karena status
 * kembali MENUNGGU setelah kirim, tautan yang sama otomatis mati.
 */

/** Ringkasan KK + anggota untuk halaman perbaikan. Tanpa kolom internal. */
export type PerbaikanData = {
	id_keluarga: string;
	no_kk: string;
	nama_kepala_keluarga: string;
	alamat: string;
	blok_gang: string;
	status_kepemilikan_rumah: string;
	no_telepon_kk: string;
	email_kk: string;
	catatan_verifikasi: string;
	anggota: Array<{
		nik: string;
		nama_lengkap: string;
		jenis_kelamin: string;
		tempat_lahir: string;
		tanggal_lahir: string;
		agama: string;
		pendidikan_terakhir: string;
		jenis_pekerjaan: string;
		golongan_darah: string;
		status_perkawinan: string;
		status_hubungan_dalam_keluarga: string;
		kewarganegaraan: string;
		no_paspor: string;
		no_kitas_kitap: string;
		nama_ayah: string;
		nama_ibu: string;
		no_telepon: string;
	}>;
};

export class PerbaikanTidakBerlaku extends Error {}

/** Jalankan `fn` di dalam RT yang tertulis di token. */
async function diDalamRt(
	hasil: Extract<HasilToken, { ok: true }>,
	fn: () => Promise<unknown>,
): Promise<unknown> {
	const tenant = await findTenant(hasil.idRt);
	if (!tenant) throw new PerbaikanTidakBerlaku("RT tidak dikenal");
	return runWithTenant(tenant as Tenant, fn);
}

/**
 * Data KK untuk halaman perbaikan.
 *
 * Token hanya berlaku selama KK berstatus PERLU PERBAIKAN — begitu pengurus
 * memverifikasi (atau warga sudah mengirim perbaikan), tautan mati. Pemeriksaan
 * ini terjadi SEBELUM data pribadi apa pun dibaca, jadi token kedaluwarsa tidak
 * pernah membocorkan isi KK.
 */
export async function ambilDataPerbaikan(
	token: string,
): Promise<PerbaikanData> {
	const hasil = bacaTokenPerbaikan(token);
	if (!hasil.ok) {
		throw new PerbaikanTidakBerlaku(
			hasil.alasan === "kedaluwarsa"
				? "Tautan sudah kedaluwarsa. Minta tautan baru ke pengurus RT."
				: "Tautan tidak dikenal.",
		);
	}

	return diDalamRt(hasil, async () => {
		const kk = (await getAll("keluarga")).find(
			(r) => r.id_keluarga === hasil.idKeluarga,
		);
		if (!kk) throw new PerbaikanTidakBerlaku("Data KK tidak ditemukan.");
		if (kk.status_verifikasi !== STATUS.PERBAIKAN) {
			throw new PerbaikanTidakBerlaku(
				"Tautan ini sudah tidak berlaku. Minta tautan baru ke pengurus RT.",
			);
		}
		const warga = (await getAll("warga")).filter(
			(w) => w.id_keluarga === kk.id_keluarga && w.is_aktif !== "FALSE",
		);
		return {
			id_keluarga: kk.id_keluarga,
			no_kk: kk.no_kk,
			nama_kepala_keluarga: kk.nama_kepala_keluarga,
			alamat: kk.alamat,
			blok_gang: kk.blok_gang ?? "",
			status_kepemilikan_rumah: kk.status_kepemilikan_rumah,
			no_telepon_kk: kk.no_telepon_kk ?? "",
			email_kk: kk.email_kk ?? "",
			catatan_verifikasi: kk.catatan_verifikasi ?? "",
			anggota: warga.map((w) => ({
				nik: w.nik,
				nama_lengkap: w.nama_lengkap,
				jenis_kelamin: w.jenis_kelamin,
				tempat_lahir: w.tempat_lahir,
				tanggal_lahir: w.tanggal_lahir,
				agama: w.agama,
				pendidikan_terakhir: w.pendidikan_terakhir,
				jenis_pekerjaan: w.jenis_pekerjaan,
				golongan_darah: w.golongan_darah ?? "Tidak Tahu",
				status_perkawinan: w.status_perkawinan,
				status_hubungan_dalam_keluarga: w.status_hubungan_dalam_keluarga,
				kewarganegaraan: w.kewarganegaraan ?? "WNI",
				no_paspor: w.no_paspor ?? "",
				no_kitas_kitap: w.no_kitas_kitap ?? "",
				nama_ayah: w.nama_ayah,
				nama_ibu: w.nama_ibu,
				no_telepon: w.no_telepon ?? "",
			})),
		} as PerbaikanData;
	}) as Promise<PerbaikanData>;
}

/**
 * Simpan perbaikan dari warga.
 *
 * Anggota lama dihapus lalu ditulis ulang dari payload: form perbaikan memakai
 * skema yang sama dengan pendaftaran (satu-satunya sumber aturan validasi), jadi
 * menghapus-tulis lebih sederhana dan lebih sulit salah daripada mencocokkan
 * baris lama dengan baris baru satu per satu.
 *
 * `diperbarui_pada` juga diubah supaya pemeriksaan versi (optimistic lock) di
 * dashboard tahu data sudah bergerak.
 *
 * ponytail: hapus-tulis bukan transaksi. Hapusnya batch dan tulisnya satu
 * panggilan, jadi jendela rusaknya sempit — kalau proses tetap mati di antara
 * keduanya, KK kehilangan anggota tapi statusnya tetap PERLU PERBAIKAN dan
 * tautannya masih hidup, jadi warga bisa mengirim ulang.
 */
export async function simpanPerbaikan(
	token: string,
	input: KeluargaCreateInput,
): Promise<{ ok: true }> {
	const hasil = bacaTokenPerbaikan(token);
	if (!hasil.ok) {
		throw new PerbaikanTidakBerlaku(
			hasil.alasan === "kedaluwarsa"
				? "Tautan sudah kedaluwarsa. Minta tautan baru ke pengurus RT."
				: "Tautan tidak dikenal.",
		);
	}

	return diDalamRt(hasil, async () => {
		const kk = (await getAll("keluarga")).find(
			(r) => r.id_keluarga === hasil.idKeluarga,
		);
		if (!kk) throw new PerbaikanTidakBerlaku("Data KK tidak ditemukan.");
		if (kk.status_verifikasi !== STATUS.PERBAIKAN) {
			throw new PerbaikanTidakBerlaku(
				"Tautan ini sudah tidak berlaku. Minta tautan baru ke pengurus RT.",
			);
		}

		// Nomor KK & NIK tidak boleh berubah lewat tautan: identitas warga
		// dipakai lintas surat/verifikasi, dan mengubahnya di sini akan memutus
		// kaitan data tanpa jejak pengurus.
		if (input.no_kk !== kk.no_kk) {
			throw new PerbaikanTidakBerlaku(
				"Nomor KK tidak bisa diubah lewat tautan perbaikan.",
			);
		}

		const kepala = input.anggota.find(
			(a) => a.status_hubungan_dalam_keluarga === "Kepala Keluarga",
		);
		if (!kepala) throw new Error("Kepala Keluarga tidak ditemukan");

		const actor = `perbaikan:${kk.no_kk}`;
		const now = new Date().toISOString();

		// Hapus anggota lama, tulis yang baru. Satu panggilan batch: loop
		// deleteRow per baris = 3N panggilan Sheets dan Vercel Hobby (10 s)
		// mematikan request di tengah, meninggalkan hapus yang separuh jadi.
		const lama = (await getAll("warga")).filter(
			(w) => w.id_keluarga === kk.id_keluarga,
		);
		await deleteRows(
			"warga",
			"id_warga",
			lama.map((w) => w.id_warga),
		);

		await appendRows(
			"warga",
			input.anggota.map((a) => ({
				id_warga: ulid(),
				id_keluarga: kk.id_keluarga,
				no_kk: kk.no_kk,
				nik: a.nik,
				nama_lengkap: a.nama_lengkap.toUpperCase(),
				jenis_kelamin: a.jenis_kelamin,
				tempat_lahir: a.tempat_lahir,
				tanggal_lahir: a.tanggal_lahir,
				agama: a.agama,
				pendidikan_terakhir: a.pendidikan_terakhir,
				jenis_pekerjaan: a.jenis_pekerjaan,
				golongan_darah: a.golongan_darah,
				status_perkawinan: a.status_perkawinan,
				status_hubungan_dalam_keluarga: a.status_hubungan_dalam_keluarga,
				kewarganegaraan: a.kewarganegaraan,
				no_paspor: a.kewarganegaraan === "WNA" ? a.no_paspor : "",
				no_kitas_kitap: a.kewarganegaraan === "WNA" ? a.no_kitas_kitap : "",
				nama_ayah: a.nama_ayah,
				nama_ibu: a.nama_ibu,
				no_telepon: a.no_telepon,
				status_tinggal: "Tinggal di RT",
				// Ikut status KK: warga dari KK yang diminta perbaikan belum sah.
				status_verifikasi: STATUS.MENUNGGU,
				dibuat_oleh: actor,
				dibuat_pada: now,
				diperbarui_oleh: actor,
				diperbarui_pada: now,
				is_aktif: "TRUE",
			})),
		);

		// KK kembali ke antrean; catatan lama dibersihkan supaya pengurus
		// menilai data yang baru, bukan membaca keluhan sebelumnya.
		await updateBy("keluarga", "id_keluarga", kk.id_keluarga, {
			nama_kepala_keluarga: kepala.nama_lengkap,
			nik_kepala_keluarga: kepala.nik,
			alamat: input.alamat,
			blok_gang: input.blok_gang,
			status_kepemilikan_rumah: input.status_kepemilikan_rumah,
			no_telepon_kk: input.no_telepon_kk,
			email_kk: input.email_kk,
			jumlah_anggota: String(input.anggota.length),
			status_verifikasi: STATUS.MENUNGGU,
			catatan_verifikasi: "",
			diperbarui_oleh: actor,
			diperbarui_pada: now,
		});

		invalidate("keluarga");
		invalidate("warga");
		return { ok: true as const };
	}) as Promise<{ ok: true }>;
}
