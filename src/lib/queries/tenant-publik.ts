"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { qk } from "./keys";

/** Satu RT yang boleh diketahui publik — hanya identitas, bukan data warga. */
export type TenantPublik = {
	idRt: string;
	namaRt: string;
	rw: string;
	kelurahan: string;
};

/**
 * Daftar RT yang bisa dipilih di halaman publik.
 *
 * Kenapa perlu (Udi 2026-09-28): jalur publik mensyaratkan `?rt=<slug>`, tapi
 * tamu tidak tahu slug-nya — jadi halaman publik selalu kosong dan terlihat
 * rusak. Endpoint ini memberi tahu RT mana yang ada supaya halaman bisa
 * memilih sendiri saat hanya ada satu RT, atau menampilkan pemilih.
 *
 * Yang dikirim HANYA identitas wilayah (`idRt`, `namaRt`, `rw`, `kelurahan`) —
 * tidak ada daftar warga, kuota, atau id spreadsheet. Endpoint-nya sengaja
 * di luar pagar sesi, jadi isinya harus tetap aman kalau dibaca siapa pun.
 */
export function useTenantPublik() {
	return useQuery({
		queryKey: qk.tenantPublik(),
		queryFn: async () =>
			(await api.get("/tenant/publik")) as unknown as { rt: TenantPublik[] },
		// Wilayah jarang berubah; tak perlu mengetuk server tiap fokus jendela.
		staleTime: 10 * 60_000,
	});
}
