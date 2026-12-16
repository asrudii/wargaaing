"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useRt, withRtParam } from "@/lib/api/client";
import {
	type FilterKas,
	KAS_FILTER_PARAMS,
	type KasCreateInput,
} from "@/lib/schemas/kas";
import { qk, ROOT } from "./keys";

/** Baris kas (bentuk Row dari sheet; `_tercoret`/`_id_rt` ditambahkan server). */
export type KasRow = Record<string, string>;

export type RingkasanKas = { saldo: number; masuk: number; keluar: number };
export type DaftarKas = { rows: KasRow[]; ringkasan: RingkasanKas };

/**
 * Query string dari filter. Nama parameternya dari `KAS_FILTER_PARAMS` supaya
 * klien dan route tak bisa berbeda pendapat soal ejaan (`kategori` vs `kat`) —
 * beda ejaan = filter diam-diam tak jalan, dan tak ada galat yang muncul.
 *
 * Nilai kosong TIDAK dikirim: `?jenis=` kosong sama artinya dengan tak ada
 * saringan, tapi ia mengotori URL yang dibagikan orang.
 */
export function qsKas(filter: FilterKas): string {
	const p = new URLSearchParams();
	for (const k of KAS_FILTER_PARAMS) {
		const v = filter[k]?.trim();
		if (v) p.set(k, v);
	}
	return p.toString();
}

/**
 * Buku kas untuk pengurus (RT sendiri, atau gabungan di mode "Semua RT"). RT ada
 * di queryKey — sama seperti daftar lain (`rt-scoped-queries.test.ts`): refetch
 * ter-key oleh RT yang akan dikirim, jadi race "data RT lama" struktural tak
 * mungkin. Query string ikut jadi key supaya mengganti saringan memicu fetch.
 */
export function useKasList(filter: FilterKas) {
	const rt = useRt();
	const qs = qsKas(filter);
	return useQuery({
		queryKey: qk.kas(rt, qs),
		queryFn: async () =>
			(await api.get(
				withRtParam(qs ? `/kas?${qs}` : "/kas", rt),
			)) as unknown as DaftarKas,
	});
}

/**
 * Buku kas RT sendiri untuk warga (read-only). Tanpa `?rt=`: server mengambil
 * RT dari sesi, dan itu disengaja — warga tak boleh memilih RT.
 */
export function useKasPublik(filter: FilterKas) {
	const qs = qsKas(filter);
	return useQuery({
		queryKey: qk.kasPublik(qs),
		queryFn: async () =>
			(await api.get(
				qs ? `/kas/publik?${qs}` : "/kas/publik",
			)) as unknown as DaftarKas,
	});
}

/**
 * BUKU KAS RW SENDIRI — untuk pengurus RW.
 *
 * DIUBAH Udi 2026-09-28: "kas rw itu harus punya sendiri, bukan gabungan kas
 * dari RT… jadi RW juga punya kas. bisa nambah keluar yang tidak melibatkan RT."
 *
 * Sebelumnya hook ini mengirim `?id_rt=` untuk menurunkan tab per-RT dari rekap
 * gabungan. Buku RW sekarang satu tab miliknya sendiri, jadi `id_rt` tidak lagi
 * bermakna dan TIDAK dikirim — server akan mengabaikannya, dan menuliskan
 * parameter yang tak berguna adalah cara menyesatkan pembaca berikutnya.
 */
export function useKasRw(filter: FilterKas) {
	const rt = useRt();
	const qs = qsKas(filter);
	return useQuery({
		queryKey: qk.kasRw(rt, qs),
		queryFn: async () =>
			(await api.get(qs ? `/kas/rw?${qs}` : "/kas/rw")) as unknown as DaftarKas,
	});
}

/**
 * Catat transaksi ke buku RW.
 *
 * Terpisah dari `useKasCatat` (bukan satu hook ber-parameter `endpoint`) karena
 * invalidasi cache-nya BERBEDA: kas RT meng-invalidate `["kas"]`, kas RW
 * `["kas-rw"]`. Menyatukannya berarti setiap catat kas RT juga menyegarkan buku
 * RW — atau sebaliknya, dan yang kedua membuat buku RW menyajikan saldo basi
 * setelah mencatat (persis kelas bug yang ditutup `invalidate` di `cache.ts`).
 */
export function useKasRwCatat() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async (body: KasCreateInput) => api.post("/kas/rw", body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.kas, "rw"] });
		},
	});
}

/** Koreksi entri buku RW — `PATCH /kas/rw?id=` (bukan `/kas/<id>/storno`). */
export function useKasRwKoreksi() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			keterangan,
		}: {
			id: string;
			keterangan?: string;
		}) => api.patch(`/kas/rw?id=${encodeURIComponent(id)}`, { keterangan }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.kas, "rw"] });
		},
	});
}

/** Catat transaksi. `api` sudah membuka envelope `data` (jangan `.data.data`). */
export function useKasCatat() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			rt: _rt,
			...body
		}: KasCreateInput & { rt?: string }) => api.post("/kas", body),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.kas] });
		},
	});
}

/**
 * Koreksi lewat entri balik. Tidak mengirim `?rt=`: server menyelesaikan tenant
 * dari RECORD untuk superadmin mode "Semua RT", dan pengurus terkunci ke RT-nya
 * (kelas bug 3138d33 — jangan tambahkan guard aggregate di jalur by-id).
 */
export function useKasKoreksi() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			keterangan,
		}: {
			id: string;
			keterangan?: string;
		}) => api.post(`/kas/${id}/storno`, { keterangan }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.kas] });
		},
	});
}
