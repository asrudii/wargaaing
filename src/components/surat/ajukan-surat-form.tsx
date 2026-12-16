"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { HpInput } from "@/components/shared/digits-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { useAjukanSurat } from "@/lib/queries/surat";
import { JENIS_SURAT_LIST, KEPERLUAN_HINT } from "@/lib/schemas/surat";

/**
 * Formulir permohonan untuk warga yang sudah login & disetujui.
 *
 * Tidak ada kolom identitas: nama, NIK, alamat diambil server dari akun. Ini
 * yang membedakannya dari versi lama yang meminta No. KK + NIK — dulu siapa
 * pun yang tahu dua angka itu bisa memesan surat atas nama orang lain.
 */
export function AjukanSuratForm({ onSelesai }: { onSelesai?: () => void }) {
	const ajukan = useAjukanSurat();
	const [jenis, setJenis] = useState<string>(JENIS_SURAT_LIST[0]);
	const [keperluan, setKeperluan] = useState("");
	const [noHp, setNoHp] = useState("");
	const [setuju, setSetuju] = useState(false);

	async function kirim(e: React.FormEvent) {
		e.preventDefault();
		if (!setuju) {
			toast.error("Centang pernyataan kebenaran data dulu.");
			return;
		}
		try {
			const r = await ajukan.mutateAsync({
				jenis_surat: jenis,
				keperluan,
				no_hp: noHp,
				pernyataan_benar: true,
			});
			toast.success(`Permohonan terkirim. Nomor tiket ${r.nomor_tiket}`);
			setKeperluan("");
			setSetuju(false);
			onSelesai?.();
		} catch (err) {
			toast.error(
				err instanceof ApiError ? err.message : "Gagal mengirim permohonan.",
			);
		}
	}

	return (
		<form onSubmit={kirim} className="space-y-4">
			<div className="space-y-1.5">
				<Label htmlFor="s-jenis">Jenis surat</Label>
				<Select value={jenis} onValueChange={setJenis}>
					<SelectTrigger id="s-jenis" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{JENIS_SURAT_LIST.map((j) => (
							<SelectItem key={j} value={j}>
								{j}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			<div className="space-y-1.5">
				<Label htmlFor="s-keperluan">Keperluan</Label>
				<Textarea
					id="s-keperluan"
					value={keperluan}
					onChange={(e) => setKeperluan(e.target.value)}
					placeholder={KEPERLUAN_HINT[jenis] ?? "Tuliskan keperluanmu"}
					rows={3}
					maxLength={300}
					required
				/>
			</div>

			<div className="space-y-1.5">
				<Label htmlFor="s-hp">No. HP yang bisa dihubungi</Label>
				<HpInput
					id="s-hp"
					value={noHp}
					onChange={(e) => setNoHp(e.target.value)}
					placeholder="08xxxxxxxxxx"
					inputMode="tel"
					autoComplete="tel"
					required
				/>
			</div>

			<div className="flex items-start gap-2.5 rounded-lg bg-muted/60 p-3">
				<Checkbox
					id="s-setuju"
					checked={setuju}
					onCheckedChange={(v) => setSetuju(v === true)}
				/>
				<Label
					htmlFor="s-setuju"
					className="font-normal text-muted-foreground text-xs leading-relaxed"
				>
					Saya menyatakan data dan keperluan di atas benar. Surat yang terbit
					memakai data warga milik akun ini.
				</Label>
			</div>

			<Button type="submit" disabled={ajukan.isPending} className="w-full">
				{ajukan.isPending ? (
					<Loader2 className="size-4 animate-spin" />
				) : (
					<Send className="size-4" />
				)}
				Kirim permohonan
			</Button>
		</form>
	);
}
