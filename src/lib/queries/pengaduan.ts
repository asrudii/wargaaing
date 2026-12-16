"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getSelectedRt, useRt, withRtParam } from "@/lib/api/client";
import type { PengaduanUpdateInput } from "@/lib/schemas/pengaduan";
import { qk, ROOT } from "./keys";

/** Baris aduan lengkap (pengurus). Bentuknya Row dari sheet. */
export type AduanRow = Record<string, string>;

/** Antrean aduan untuk pengurus. Aggregates all RTs if no specific RT. */
export function usePengaduanList() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.pengaduan(rt),
		queryFn: async () =>
			(await api.get(withRtParam("/pengaduan", rt))) as unknown as AduanRow[],
	});
}

/** Ubah status aduan. Menyegarkan antrean + hitungan dashboard. */
export function usePengaduanUpdate() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async ({
			id,
			...body
		}: { id: string; rt?: string } & PengaduanUpdateInput) => {
			const rt = body.rt ?? (await getSelectedRt());
			const { rt: _rt, ...rest } = body;
			return api.patch(withRtParam(`/pengaduan/${id}`, rt), rest);
		},
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: [ROOT.pengaduan] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}
