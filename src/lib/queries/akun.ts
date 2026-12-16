"use client";

import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { DaftarAkunInput } from "@/lib/schemas/akun";

export type HasilDaftar = {
	email: string;
	username: string;
	nama: string;
	status: string;
};

/**
 * Daftar akun lokal. Setelah sukses pemanggil WAJIB memanggil `signIn` sendiri —
 * pendaftaran tidak sekaligus masuk, karena akun baru berstatus `pending` dan
 * alurnya harus sama dengan jalur Google (masuk → /lengkapi → tunggu Ketua RT).
 */
export function useDaftarAkun() {
	return useMutation({
		mutationFn: (input: DaftarAkunInput) =>
			api.post("/akun/daftar", input) as Promise<HasilDaftar>,
	});
}
