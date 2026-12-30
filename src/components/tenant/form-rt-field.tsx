"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { announceRtChange, onRtChange } from "@/lib/tenant/rt-bus";

type RtOpt = { id_rt: string; nama_rt: string; rw: string };

export type FormRtState = {
	selected: string;
	rtList: RtOpt[];
	isAggregate: boolean;
	locked: boolean;
	loading: boolean;
};

/**
 * Hook: ambil state RT untuk form. Superadmin aggregate → wajib pilih RT.
 * Kembalikan { selected, rtList, isAggregate, locked, loading, setSelected }.
 */
export function useFormRt(opts?: { skip?: boolean }): FormRtState & {
	setSelected: (v: string) => void;
} {
	const [rt, setRt] = useState<RtOpt[]>([]);
	const [selected, setSelectedState] = useState("");
	const [locked, setLocked] = useState(false);
	const [loading, setLoading] = useState(true);

	// skip: form publik tidak punya sesi login — /tenant/selected 401 dan RT
	// sudah dipilih lewat PilihRt, jadi jangan fetch sama sekali.
	useEffect(() => {
		if (opts?.skip) {
			setLoading(false);
			return;
		}
		let aktif = true;
		setLoading(true);
		fetch("/api/v1/tenant/selected")
			.then((r) => r.json())
			.then((j) => {
				if (aktif && j?.data) {
					const list = (j.data.rt ?? []) as RtOpt[];
					const filtered = list.filter((x) => x.id_rt !== "_all");
					setRt(filtered);
					const cur = j.data.selected?.id_rt ?? "";
					setSelectedState(cur !== "_all" ? cur : "");
					setLocked(!!j.data.locked);
				}
			})
			.finally(() => {
				if (aktif) setLoading(false);
			});
		return () => {
			aktif = false;
		};
	}, [opts?.skip]);

	// Listen to RT switcher changes in header — form auto-syncs.
	useEffect(
		() =>
			onRtChange((rt) => {
				if (rt && rt !== "_all") setSelectedState(rt);
			}),
		[],
	);

	const isAggregate = !selected || selected === "_all";

	const setSelected = (v: string) => {
		setSelectedState(v);
		// Also sync the header cookie so all pages reflect this choice.
		if (v) {
			fetch("/api/v1/tenant/select", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ rt: v }),
			}).catch(() => {});
			// Via bus: sync ke listener tab ini (_rtCache, refetch, switch
			// state) + broadcast ke tab lain — jangan dispatch manual.
			announceRtChange(v);
		}
	};

	return { selected, rtList: rt, isAggregate, locked, loading, setSelected };
}

/**
 * Field dropdown RT untuk superadmin yang boleh memilih RT.
 * PRD 4.1: field TETAP tampil setelah RT dipilih (menampilkan RT terpilih,
 * bisa diganti) — jangan hilang begitu selected terisi. Yang bergantung
 * isAggregate cukup gerbang submit di handler form, bukan visibilitas field.
 * locked (akun per-RT dengan id_rt tetap) tetap menyembunyikan field ini.
 */
export function FormRtField({
	rt,
	className,
	error,
}: {
	rt: {
		selected: string;
		rtList: RtOpt[];
		isAggregate: boolean;
		locked: boolean;
		setSelected: (v: string) => void;
	};
	className?: string;
	/** Pesan validasi (mis. "Pilih RT dulu untuk lanjut."). */
	error?: string;
}) {
	if (rt.rtList.length === 0 || rt.locked) return null;

	return (
		<div className={`space-y-1.5 ${className ?? ""}`}>
			<Label className={rt.isAggregate ? "text-destructive" : undefined}>
				RT Data{" "}
				{rt.isAggregate ? <span className="text-destructive">*</span> : null}
			</Label>
			<Select value={rt.selected} onValueChange={rt.setSelected}>
				<SelectTrigger className="w-full min-w-[200px]">
					<SelectValue placeholder="Pilih RT..." />
				</SelectTrigger>
				<SelectContent>
					{rt.rtList.map((r) => (
						<SelectItem key={r.id_rt} value={r.id_rt}>
							{r.nama_rt}
							{r.rw ? ` (RW ${r.rw})` : ""}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{error ? (
				<p className="text-destructive text-sm">{error}</p>
			) : rt.isAggregate ? (
				<p className="text-muted-foreground text-xs">
					Wajib pilih RT sebelum menyimpan.
				</p>
			) : null}
		</div>
	);
}
