"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useRt } from "@/lib/api/client";
import { pakaiDaftarSegar } from "@/lib/queries/keluarga";
import { ROOT } from "./keys";

type VerifikasiVars =
	| { id: string; aksi: "verifikasi" }
	| { id: string; aksi: "perbaikan"; catatan: string };

/**
 * `tautan` terisi hanya untuk aksi "perbaikan" (lihat route verifikasi/[id]).
 * `daftar` = daftar KK segar dari server (lihat catatan cache di
 * `lib/queries/keluarga.ts`); ditulis langsung ke cache supaya antrean
 * ter-update tanpa refetch.
 */
export type VerifikasiHasil = {
	ok: true;
	tautan: string | null;
	daftar?: unknown;
};

/**
 * Kirim aksi verifikasi ke server. Dipisah dari hook supaya bisa diuji tanpa
 * React — pin regresi double-unwrap envelope (laporan 12 Sep).
 *
 * Interceptor respons di `lib/api/client.ts` sudah membuka `{ data, error }`,
 * jadi nilai yang di-await DI SINI adalah payloadnya sendiri. Membukanya sekali
 * lagi memberi `undefined` lalu melempar TypeError di dalam mutationFn —
 * lemparan sebelum resolve membuat `onSuccess` tidak pernah jalan (tanpa toast,
 * tanpa invalidate) sehingga antrean tampak diam.
 */
export async function kirimVerifikasi(
	vars: VerifikasiVars,
): Promise<VerifikasiHasil> {
	const { id, ...body } = vars;
	return (await api.post(
		`/verifikasi/${id}`,
		body,
	)) as unknown as VerifikasiHasil;
}

/** Approve or request changes on a KK. Invalidates queue + register. */
export function useVerifikasiMutation() {
	const qc = useQueryClient();
	const rt = useRt();
	return useMutation({
		mutationFn: kirimVerifikasi,
		onSuccess: (hasil) => {
			pakaiDaftarSegar(qc, "keluarga", hasil?.daftar, rt);
			qc.invalidateQueries({ queryKey: [ROOT.verifikasi] });
			qc.invalidateQueries({ queryKey: [ROOT.warga] });
			qc.invalidateQueries({ queryKey: [ROOT.keluarga] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}
