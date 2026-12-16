"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	type ApiError,
	api,
	getSelectedRt,
	useRt,
	withRtParam,
} from "@/lib/api/client";
import { pakaiDaftarSegar } from "@/lib/queries/keluarga";
import type { StatusTinggalInput } from "@/lib/schemas/keluarga";
import { qk, ROOT } from "./keys";

/** A warga row as returned by the API (header-keyed strings). */
export type WargaRow = Record<string, string>;

/** Cached list of all active warga; search/filter is done client-side. */
export function useWargaList() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.warga(rt),
		queryFn: async () =>
			(await api.get(withRtParam("/warga", rt))) as unknown as WargaRow[],
	});
}

/** One warga by id (detail view), read from the cached list where possible. */
export function useWargaDetail(id: string | undefined) {
	const rt = useRt();
	return useQuery({
		queryKey: qk.wargaDetail(rt, id ?? null),
		queryFn: async () =>
			(await api.get(withRtParam("/warga", rt))) as unknown as WargaRow[],
		enabled: !!id,
		select: (rows: WargaRow[]) => rows.find((r) => r.id_warga === id) ?? null,
	});
}

/**
 * Flow D lifecycle mutation (§7.5). Sends If-Match; a 409 surfaces as an
 * ApiError with code CONFLICT so the caller can prompt a reload.
 */
export function useSetStatusTinggal(id: string) {
	const qc = useQueryClient();
	const rt = useRt();
	return useMutation({
		mutationFn: async (vars: StatusTinggalInput & { version: string }) => {
			const { version, ...body } = vars;
			const rtNow = await getSelectedRt();
			return api.post(withRtParam(`/warga/${id}/status-tinggal`, rtNow), body, {
				headers: { "x-expected-version": version },
			});
		},
		onSuccess: (hasil) => {
			// Respons membawa daftar warga SEGAR; tulis langsung ke cache supaya
			// warga yang sudah pindah/meninggal langsung hilang dari daftar.
			const { daftar } = (hasil ?? {}) as { daftar?: unknown };
			pakaiDaftarSegar(qc, "warga", daftar, rt);
			qc.invalidateQueries({ queryKey: [ROOT.warga] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}

export type { ApiError };
