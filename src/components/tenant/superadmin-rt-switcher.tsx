"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { announceRtChange } from "@/lib/tenant/rt-bus";

type RtOpt = { id_rt: string; nama_rt: string; rw: string };

export function SuperadminRtSwitcher() {
	const router = useRouter();
	const [rt, setRt] = useState<RtOpt[]>([]);
	const [selected, setSelected] = useState<string>("");
	const [locked, setLocked] = useState(false);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		fetch("/api/v1/tenant/selected")
			.then((r) => r.json())
			.then((j) => {
				if (j?.data) {
					setRt(j.data.rt ?? []);
					setSelected(j.data.selected?.id_rt ?? "");
					setLocked(!!j.data.locked);
				}
			})
			.finally(() => setLoading(false));
	}, []);

	async function ganti(next: string) {
		setSaving(true);
		const res = await fetch("/api/v1/tenant/select", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ rt: next }),
		});
		if (res.ok) {
			setSelected(next);
			// Notify form components on this page AND other tabs (superadmin
			// sering buka 2 tab; tanpa broadcast, tab lama memakai cache RT
			// lama dan menampilkan data RT yang salah).
			announceRtChange(next);
			router.refresh();
		}
		setSaving(false);
	}

	if (loading || rt.length === 0 || locked) return null;

	return (
		<div className="flex items-center gap-2">
			{/* Label disembunyikan di mobile — ruang header sempit, biar tak
			    bertabrakan dengan logo + avatar (overlap user report). */}
			<span className="hidden text-muted-foreground text-xs sm:inline">
				Filter:
			</span>
			<Select value={selected} onValueChange={ganti} disabled={saving}>
				<SelectTrigger className="h-8 w-[124px] sm:w-[180px]">
					<SelectValue placeholder="Semua RT" />
				</SelectTrigger>
				<SelectContent position="popper" className="min-w-[180px]">
					{rt.map((r) => (
						<SelectItem key={r.id_rt} value={r.id_rt}>
							{r.nama_rt}
							{r.rw ? ` (RW ${r.rw})` : ""}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
