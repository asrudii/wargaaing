"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { KlaimWargaInput } from "@/lib/schemas/registrasi";
import { qk, ROOT } from "./keys";

/** Klaim identitas milik akun sendiri (halaman menunggu persetujuan). */
export function useKlaimSaya() {
	return useQuery({
		queryKey: qk.registrasiKlaim(),
		queryFn: () =>
			api.get("/registrasi/klaim") as Promise<{
				status: string;
				id_rt: string;
				no_kk: string;
				nik: string;
				nama: string;
				no_hp: string;
			}>,
	});
}

export function useSimpanKlaim() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (input: KlaimWargaInput) =>
			api.put("/registrasi/klaim", input) as Promise<{
				tersimpan: boolean;
			}>,
		onSuccess: () => qc.invalidateQueries({ queryKey: [ROOT.registrasi] }),
	});
}

export type RegistrasiPending = {
	email: string;
	nama: string;
	no_kk_klaim: string;
	nik_klaim: string;
	nama_klaim: string;
	no_hp: string;
	id_rt: string | null;
	dibuat_pada: string;
};

/** Antrean registrasi untuk Ketua RT. */
export function useRegistrasiPending() {
	return useQuery({
		queryKey: qk.registrasiPending(),
		queryFn: () => api.get("/registrasi") as Promise<RegistrasiPending[]>,
	});
}

export function usePutusRegistrasi() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async (v: {
			email: string;
			keputusan: "aktif" | "ditolak";
			catatan?: string;
		}) =>
			(await api.patch("/registrasi", v)) as {
				updated: unknown;
				antrean?: RegistrasiPending[];
				users?: unknown[];
			},
		onSuccess: (res) => {
			// Server membalas antrean SEGAR hasil tulis (listRegistrasiPendingFresh,
			// bypass cache 60s). Itu satu-satunya sumber yang boleh menulis cache
			// di sini.
			//
			// KENAPA TIDAK MEMBATALKAN QUERY SETELAH setQueryData:
			// pembatalan menandai query basi DAN langsung memicu refetch untuk
			// query yang sedang aktif (antrean ini sedang tampil, jadi selalu
			// aktif). Refetch itu adalah GET /api/v1/registrasi yang membaca
			// `listRegistrasiPending()` → `listUsers()` → snapshot server ber-TTL
			// 60 detik. Di Vercel snapshot itu tinggal di instance yang menangani
			// GET, yang TIDAK harus instance yang barusan menangani PATCH. Jadi
			// urutannya menjadi: tulis data benar → langsung ditimpa hasil GET
			// dari snapshot lama → baris yang sudah disetujui muncul lagi, dan
			// baru hilang setelah TTL habis / di-refresh berkali-kali sampai
			// mendarat di instance yang sudah bersih. Persis gejala yang
			// dilaporkan Udi 2026-10-20.
			//
			// Karena balasan PATCH sudah final, tidak ada yang perlu di-refetch.
			// Yang perlu dibereskan hanya query LAIN yang tidak dibawa balasan:
			// daftar akun (/akun) dan angka lonceng.
			if (Array.isArray(res?.antrean)) {
				qc.setQueryData<RegistrasiPending[]>(
					qk.registrasiPending(),
					res.antrean,
				);
				// Badge memakai kunci TERPISAH `["users","pending-count"]`. React
				// Query mencocokkan awalan kunci secara UTUH, jadi menulis
				// `["users"]` tidak menyentuhnya — tanpa baris ini lonceng tetap
				// menghitung pendaftar yang barusan disetujui sampai refetch 60s.
				qc.setQueryData<{ count: number }>(["users", "pending-count"], {
					count: res.antrean.length,
				});
			}
			// Daftar akun: hanya superadmin yang menerima `users` di balasan.
			// `rt` (pemilih RT) dipertahankan dari cache lama — balasan ini tidak
			// membawanya.
			if (Array.isArray(res?.users)) {
				qc.setQueryData(
					["users"],
					(old: { users: unknown[]; rt: unknown[] } | undefined) => ({
						users: res.users,
						rt: old?.rt ?? [],
					}),
				);
			}
		},
	});
}
