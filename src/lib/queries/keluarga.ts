"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ApiError,
	api,
	getSelectedRt,
	useRt,
	withRtParam,
} from "@/lib/api/client";
import type {
	KeluargaUpdateInput,
	WargaUpdateInput,
} from "@/lib/schemas/keluarga";
import { qk, ROOT } from "./keys";

/** A KK row as returned by the API (header-keyed strings). */
export type KeluargaRow = Record<string, string>;

/** Cached list of all active KK (pengurus register). */
export function useKeluargaList() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.keluarga(rt),
		queryFn: async () =>
			(await api.get(withRtParam("/keluarga", rt))) as unknown as KeluargaRow[],
	});
}

/**
 * Tulis daftar segar dari respons tulis ke cache list.
 *
 * Query key list ber-RT (`["keluarga","list",rt]`). Di mode "Semua RT" (rt = "")
 * daftarnya gabungan lintas-RT, sedangkan respons tulis hanya memuat satu RT —
 * menimpanya akan menyembunyikan RT lain, jadi di mode itu refetch biasa yang
 * dipakai.
 */
export function pakaiDaftarSegar(
	qc: ReturnType<typeof useQueryClient>,
	tabel: "keluarga" | "warga",
	daftar: unknown,
	rt: string,
) {
	if (!rt || !Array.isArray(daftar)) return;
	qc.setQueryData([tabel, "list", rt], daftar);
}

/** One KK by id. Detail view + edit-form seed. */
export function useKeluargaDetail(id: string | undefined) {
	const rt = useRt();
	return useQuery({
		queryKey: qk.keluargaDetail(rt, id ?? null),
		queryFn: async () =>
			(await api.get(
				withRtParam(`/keluarga/${id}`, rt),
			)) as unknown as KeluargaRow,
		enabled: !!id,
	});
}

/**
 * Edit a KK. Sends `If-Match: <diperbarui_pada>` for the optimistic lock
 * (§8) — the caller passes the version it read. A 409 surfaces as ApiError
 * with code "CONFLICT" so the form can show the "someone else edited" dialog.
 * NOT optimistic: a 40-field write must show its real result (§5.3.2).
 * Superadmin in aggregate mode must pass `rt` in the patch object.
 */
export function useUpdateKeluarga(id: string) {
	const qc = useQueryClient();
	const rt = useRt();
	return useMutation({
		mutationFn: async (vars: {
			patch: KeluargaUpdateInput & { rt?: string };
			version: string;
		}) => {
			const { rt, ...body } = vars.patch;
			const url = withRtParam(`/keluarga/${id}`, rt ?? (await getSelectedRt()));
			return api.patch(url, body, {
				headers: { "x-expected-version": vars.version },
			});
		},
		onSuccess: (hasil) => {
			const { daftar } = (hasil ?? {}) as { daftar?: unknown };
			pakaiDaftarSegar(qc, "keluarga", daftar, rt);
			qc.invalidateQueries({ queryKey: [ROOT.keluarga] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}

/** Edit a warga. Same optimistic-lock contract as KK (§8). */
export function useUpdateWarga(id: string) {
	const qc = useQueryClient();
	const rt = useRt();
	return useMutation({
		mutationFn: async (vars: {
			patch: WargaUpdateInput & { rt?: string };
			version: string;
		}) => {
			const { rt, ...body } = vars.patch;
			const url = withRtParam(`/warga/${id}`, rt ?? (await getSelectedRt()));
			return api.patch(url, body, {
				headers: { "x-expected-version": vars.version },
			});
		},
		onSuccess: (hasil) => {
			const { daftar } = (hasil ?? {}) as { daftar?: unknown };
			pakaiDaftarSegar(qc, "warga", daftar, rt);
			qc.invalidateQueries({ queryKey: [ROOT.warga] });
			qc.invalidateQueries({ queryKey: [ROOT.keluarga] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}

/**
 * Soft-delete a KK + members (§8). Sends `If-Match: <diperbarui_pada>`;
 * a 409 surfaces as ApiError code "CONFLICT" for the "reload first" prompt.
 * Superadmin in aggregate mode must pass `rt` in vars.
 */
export function useDeleteKeluarga() {
	const qc = useQueryClient();
	const rt = useRt();
	return useMutation({
		mutationFn: async (vars: { id: string; version: string; rt?: string }) => {
			const url = withRtParam(
				`/keluarga/${vars.id}`,
				vars.rt ?? (await getSelectedRt()),
			);
			return api.delete(url, {
				headers: { "x-expected-version": vars.version },
			});
		},
		onSuccess: (hasil) => {
			const { daftar } = (hasil ?? {}) as { daftar?: unknown };
			pakaiDaftarSegar(qc, "keluarga", daftar, rt);
			qc.invalidateQueries({ queryKey: [ROOT.keluarga] });
			qc.invalidateQueries({ queryKey: [ROOT.warga] });
			qc.invalidateQueries({ queryKey: [ROOT.dashboard] });
		},
	});
}

export { ApiError };
