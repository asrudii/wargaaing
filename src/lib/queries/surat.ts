"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getSelectedRt, useRt, withRtParam } from "@/lib/api/client";
import { qk, ROOT } from "./keys";

/** Baris surat mentah dari sheet (antrean pengurus). */
export type SuratRow = Record<string, string>;

/** Antrean permohonan surat untuk pengurus. Aggregates all RTs if no specific RT. */
export function useSuratList() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.surat(rt),
		queryFn: async () =>
			(await api.get(withRtParam("/surat", rt))) as unknown as SuratRow[],
	});
}

/** Setujui / tolak / batalkan. Requires ?rt= in superadmin aggregate mode. */
export function useSuratDecision() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			...body
		}: {
			id: string;
			status_surat: string;
			catatan_pengurus?: string;
			rt?: string;
		}) => {
			const rt = body.rt ?? (await getSelectedRt());
			const { rt: _rt, ...rest } = body;
			return api.patch(withRtParam(`/surat/${id}`, rt), rest);
		},
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.surat] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}

/** Ringkasan satu permohonan milik warga sendiri (tanpa data pribadi lain). */
export type SuratSaya = {
	nomor_tiket: string;
	jenis_surat: string;
	status_surat: string;
	nomor_surat: string;
	kode_verifikasi: string;
	keperluan: string;
	catatan_pengurus: string;
	tanggal_terbit: string;
	dibuat_pada: string;
};

/** Permohonan milik akun yang login — halaman "Surat Saya". */
export function useSuratSaya() {
	return useQuery({
		queryKey: qk.suratSaya(useRt()),
		queryFn: async () =>
			(await api.get("/surat/saya")) as unknown as SuratSaya[],
	});
}

/** Ajukan permohonan baru. Identitas diambil server dari akun. */
export function useAjukanSurat() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (body: {
			jenis_surat: string;
			keperluan: string;
			no_hp: string;
			pernyataan_benar: true;
		}) => api.post("/surat/ajukan", body) as Promise<{ nomor_tiket: string }>,
		onSuccess: () => qc.invalidateQueries({ queryKey: [ROOT.surat] }),
	});
}
