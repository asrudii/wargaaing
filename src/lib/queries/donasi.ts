"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useRt, withRtParam } from "@/lib/api/client";
import type {
	DonasiCreateInput,
	DonasiUpdateInput,
	KontribusiAksi,
	KontribusiCreateInput,
} from "@/lib/schemas/donasi";
import { qk, ROOT } from "./keys";

/** Baris sheet; `_tercoret` ditambahkan server. */
export type DonasiRow = Record<string, string>;

export type DonasiItem = {
	row: DonasiRow;
	terkumpul: number;
	jumlahKontribusi: number;
	persen: number;
	bisaTerimaDonasi: boolean;
};

export type DonasiDetail = DonasiItem & { kontribusi: DonasiRow[] };

/**
 * `rt` ikut di queryKey seperti daftar lain — refetch ter-key oleh RT yang akan
 * dikirim, jadi race "data RT lama" struktural tak mungkin.
 *
 * `?rt=` HANYA perlu untuk superadmin yang sedang memilih RT; pengurus ber-id_rt
 * selalu dikunci server ke RT-nya sendiri.
 */
export function useDonasiList() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.donasi(rt),
		queryFn: async () =>
			(await api.get(withRtParam("/donasi", rt))) as unknown as DonasiItem[],
	});
}

export function useDonasiDetail(id: string | null) {
	const rt = useRt();
	return useQuery({
		queryKey: qk.donasiDetail(rt, id),
		enabled: !!id,
		queryFn: async () =>
			(await api.get(
				withRtParam(`/donasi?id=${encodeURIComponent(id as string)}`, rt),
			)) as unknown as DonasiDetail,
	});
}

/** Pengurus membuka donasi baru. RT diambil server dari sesi. */
export function useDonasiBuat() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async (body: DonasiCreateInput) => api.post("/donasi", body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.donasi] });
		},
	});
}

/**
 * Ubah kegiatan / buka-tutup. `diperbarui_pada` yang dilihat klien ikut dikirim
 * supaya server bisa menolak tulis yang menimpa perubahan orang lain (409).
 */
export function useDonasiUbah() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({ id, ...body }: DonasiUpdateInput & { id: string }) =>
			api.patch(`/donasi/${id}`, body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.donasi] });
		},
	});
}

/** Warga menyatakan donasi. Jatuh sebagai MENUNGGU sampai pengurus verifikasi. */
export function useKontribusiBuat() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			idDonasi,
			...body
		}: KontribusiCreateInput & { idDonasi: string }) =>
			api.post(`/donasi/${idDonasi}/kontribusi`, body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.donasi] });
		},
	});
}

/**
 * Donasi yang sedang dibuka di satu RT, untuk TAMU (belum login).
 *
 * Sengaja TIDAK memakai `useRt()`: tamu tidak punya RT terpilih, dan `rt` di
 * sini datang dari dropdown yang ia pilih sendiri — bukan dari sesi/cookie.
 * Karena `rt` ikut di queryKey, berpindah RT otomatis mengambil daftar RT itu,
 * dan tidak mungkin menampilkan daftar RT lama di bawah judul RT baru.
 */
export function useDonasiPublik(slugRt: string | null) {
	return useQuery({
		queryKey: qk.donasiPublik(slugRt as string),
		enabled: Boolean(slugRt),
		// Interceptor di `@/lib/api/client` SUDAH membuka envelope `{data,error}`
		// dan mengembalikan `data` saja — jadi di sini yang diterima langsung
		// array-nya. Membungkusnya lagi dengan pengecekan `d.data` akan selalu
		// menghasilkan `undefined`, dan halamannya tampil "kosong" padahal
		// datanya ada.
		queryFn: async () =>
			(await api.get(
				withRtParam("/publik/donasi", slugRt ?? ""),
			)) as unknown as DonasiPublikItem[],
	});
}

export type DonasiPublikItem = {
	id: string;
	judul: string;
	deskripsi?: string;
	target: string;
	tenggat?: string;
	bank_tujuan?: string;
	nomor_tujuan?: string;
	kontak_penanggung_jawab?: string;
	terkumpul: number;
	jumlahKontribusi: number;
	persen: number;
	bisaTerimaDonasi: boolean;
	namaRt: string;
};

/** Tamu menyatakan donasi. Jalur tulis berbeda dari warga — tanpa sesi. */
export function useKontribusiPublikBuat(slugRt: string | null) {
	return useMutation({
		mutationFn: async ({
			idDonasi,
			...body
		}: KontribusiCreateInput & { idDonasi: string }) =>
			api.post(
				withRtParam(
					`/publik/donasi?id=${encodeURIComponent(idDonasi)}`,
					slugRt ?? "",
				),
				body,
			),
	});
}

/** Verifikasi / tolak / koreksi satu kontribusi (pengurus). */
export function useKontribusiAksi() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({ id, ...body }: KontribusiAksi & { id: string }) =>
			api.post(`/donasi/kontribusi/${id}`, body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.donasi] });
		},
	});
}

/** Satu baris riwayat donasi milik akun yang login (bentuk publik). */
export type KontribusiSayaRow = {
	id_kontribusi: string;
	id_donasi: string;
	tanggal: string;
	nominal: string;
	kode_unik?: string;
	nominal_transfer?: string;
	metode_pembayaran?: string;
	status: string;
	catatan_pengurus?: string;
	is_storno?: string;
	_tercoret?: string;
	/** Alasan pengurus mengoreksi baris ini (dari baris stornonya). */
	_catatan_koreksi?: string;
	/** Judul kegiatan donasinya — kartu tanpa ini cuma nominal tanpa konteks. */
	_judul_donasi?: string;
	/** Tujuan transfer; hanya terisi selama baris masih MENUNGGU. */
	_bank_tujuan?: string;
	_nomor_tujuan?: string;
	milik_saya?: string;
};

/**
 * Riwayat donasi MILIK SENDIRI, lintas kegiatan (§6.4).
 *
 * Tanpa `?rt=`: endpoint-nya menyaring dari sesi, dan superadmin "Semua RT"
 * sudah dilayani server-side — menambahkan RT ke key cuma bikin refetch sia-sia.
 */
export function useDonasiSaya() {
	return useQuery({
		queryKey: qk.donasiSaya(useRt()),
		queryFn: async () =>
			(await api.get("/donasi/saya")) as unknown as KontribusiSayaRow[],
	});
}
