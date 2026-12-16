"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, TIMEOUT_UNGGAH_MS, useRt } from "@/lib/api/client";
import type {
	KategoriDokumen,
	VisibilitasDokumen,
} from "@/lib/schemas/dokumen";
import { qk, ROOT } from "./keys";

/**
 * Baris dokumen seperti yang dikirim server.
 *
 * Bentuknya = `kePublik()` di `lib/services/dokumen.ts`: TANPA `kunciObjek`
 * dan TANPA `diunggahOleh` — proyeksi itu dipakai jalur publik juga, jadi ia
 * memang tak pernah membawa path objek maupun email pengurus. Karena itu tipe
 * ini ditulis ulang di sini, BUKAN diimpor dari `lib/services/dokumen` (berkas
 * itu menarik `googleapis` lewat `sheets/repo` — memasukkannya ke bundel klien
 * membengkakkan halaman tanpa perlu).
 */
export type DokumenRow = {
	idDokumen: string;
	judul: string;
	deskripsi: string;
	kategori: KategoriDokumen;
	namaFile: string;
	tipeFile: string;
	ukuranBytes: number;
	visibilitas: VisibilitasDokumen;
	diunggahPada: string;
	jumlahUnduhan: number;
	isAktif: boolean;
};

export type DaftarDokumen = {
	dokumen: DokumenRow[];
	kuota: { jumlah: number; bytes: number; maksJumlah: number };
};

/**
 * Daftar dokumen aktif.
 *
 * KEPUTUSAN Udi 2026-09-28: dokumen SHARED lintas RT, jadi TIDAK ADA `?rt=`
 * di sini dan queryKey-nya tidak lagi memuat RT. Dulu RT masuk ke queryKey dan
 * URL; akibatnya ganti RT memicu fetch ulang untuk daftar yang sama, dan
 * superadmin tanpa `?rt=` kena 422 "Pilih RT spesifik untuk melihat dokumen."
 * — persis yang Udi tolak: "jadi tidak usah ada filter per RT".
 *
 * `rtPaksa` DIPERTAHANKAN di tanda tangan hanya karena halaman publik masih
 * memanggilnya; nilainya tidak lagi memengaruhi permintaan.
 */
export function useDokumenList(_rtPaksa?: string) {
	const rt = useRt();
	return useQuery({
		queryKey: qk.dokumen(rt),
		queryFn: async () =>
			(await api.get("/dokumen")) as unknown as DaftarDokumen,
	});
}

export type DokumenUnggahInput = {
	berkas: File;
	judul: string;
	deskripsi: string;
	kategori: KategoriDokumen;
	visibilitas: VisibilitasDokumen;
};

/**
 * Unggah satu dokumen sebagai `multipart/form-data`. Nama field-nya SAMA
 * dengan yang dibaca route (`berkas`, `judul`, `deskripsi`, `kategori`,
 * `visibilitas`) — kalau salah satu berganti nama, unggahan gagal 400 dengan
 * pesan validasi, bukan senyap.
 *
 * Validasi TIDAK digandakan di sini. Tipe diperiksa server dari magic bytes,
 * ukuran diperiksa sebelum isi dibaca ke memori, panjang teks lewat Zod.
 * Menyalin aturan itu ke klien cuma menghasilkan dua pesan berbeda untuk satu
 * kesalahan yang sama.
 *
 * `onProgress` dipakai untuk persentase; `null` = browser tak memberi total
 * (pemanggil menampilkan "mengunggah" tanpa angka).
 *
 * `timeout` dinaikkan KHUSUS untuk panggilan ini: timeout bawaan klien (15 s)
 * mencakup pengiriman badan berkas, jadi berkas yang sah gugur di klien saat
 * uplink lambat (lihat `TIMEOUT_UNGGAH_MS`). Klien lain sengaja tidak diubah —
 * menaikkan timeout global akan mengubah perilaku menunggu seluruh aplikasi.
 */
export function useDokumenUnggah() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			berkas,
			onProgress,
			...meta
		}: DokumenUnggahInput & {
			onProgress?: (persen: number | null) => void;
		}) => {
			const form = new FormData();
			form.set("berkas", berkas);
			for (const [k, v] of Object.entries(meta)) form.set(k, v);
			return api.post("/dokumen", form, {
				timeout: TIMEOUT_UNGGAH_MS,
				onUploadProgress: (e) => {
					if (!onProgress) return;
					const total = e.total ?? 0;
					onProgress(total > 0 ? Math.round((e.loaded / total) * 100) : null);
				},
			});
		},
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.dokumen] });
		},
	});
}

/**
 * Nonaktifkan (soft delete). Objek di penyimpanan SENGAJA tidak dihapus —
 * salah hapus masih bisa dipulihkan (keputusan 5 di doc dokumen).
 *
 * Tanpa `?rt=`: server menyelesaikan tenant dari TEMPAT BARIS ITU TERSIMPAN,
 * jadi superadmin di mode "Semua RT" tetap menulis ke spreadsheet RT yang
 * benar (kelas bug 3138d33 — jangan tambahkan guard aggregate di jalur by-id).
 */
export function useDokumenNonaktifkan() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async (idDokumen: string) =>
			api.delete(`/dokumen?id=${encodeURIComponent(idDokumen)}`),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.dokumen] });
		},
	});
}
