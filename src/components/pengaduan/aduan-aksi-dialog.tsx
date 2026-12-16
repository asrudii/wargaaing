"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { type AduanRow, usePengaduanUpdate } from "@/lib/queries/pengaduan";
import { STATUS_ADUAN } from "@/lib/schemas/pengaduan";

type Aksi = "DIPROSES" | "SELESAI" | "DITOLAK";

const COPY: Record<
	Aksi,
	{ title: string; desc: string; cta: string; wajibCatatan: boolean }
> = {
	DIPROSES: {
		title: "Tandai sedang diproses",
		desc: "Warga akan melihat aduannya sudah ditangani.",
		cta: "Tandai Diproses",
		wajibCatatan: false,
	},
	SELESAI: {
		title: "Selesaikan aduan",
		desc: "Tulis apa yang sudah dikerjakan — catatan ini yang dibaca warga.",
		cta: "Selesaikan",
		wajibCatatan: true,
	},
	DITOLAK: {
		title: "Tidak dilanjutkan",
		desc: "Jelaskan alasannya. Warga akan membaca catatan ini.",
		cta: "Tidak Dilanjutkan",
		wajibCatatan: true,
	},
};

/**
 * Dialog aksi aduan. Catatan wajib untuk SELESAI/DITOLAK (dijaga juga di
 * server): aduan ditutup tanpa alasan justru mengulang masalah yang mau
 * dipecahkan — warga tidak tahu apa yang terjadi.
 */
export function AduanAksiDialog({
	aduan,
	aksi,
	onClose,
}: {
	aduan: AduanRow | null;
	aksi: Aksi | null;
	onClose: () => void;
}) {
	const [catatan, setCatatan] = useState("");
	const mutation = usePengaduanUpdate();
	const open = Boolean(aduan && aksi);
	const copy = aksi ? COPY[aksi] : null;

	function submit() {
		if (!aduan || !aksi || !copy) return;
		if (copy.wajibCatatan && catatan.trim() === "") return;
		mutation.mutate(
			{
				id: aduan.id_pengaduan,
				status_aduan: aksi,
				catatan_pengurus: catatan.trim(),
			},
			{
				onSuccess: () => {
					toast.success(`Aduan ${aduan.nomor_tiket} → ${aksi}`);
					setCatatan("");
					onClose();
				},
				onError: (e) => {
					const msg =
						e instanceof ApiError ? e.message : "Gagal memperbarui aduan.";
					toast.error(msg);
				},
			},
		);
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(v) => {
				if (!v) {
					setCatatan("");
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{copy?.title}</DialogTitle>
					<DialogDescription>
						{aduan ? `Tiket ${aduan.nomor_tiket} — ${copy?.desc}` : copy?.desc}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-1.5">
					<Label htmlFor="catatan_aduan">
						Catatan untuk warga
						{copy?.wajibCatatan ? (
							<>
								<span className="text-destructive"> *</span>
								<span className="sr-only"> wajib diisi</span>
							</>
						) : (
							<span className="text-muted-foreground"> (opsional)</span>
						)}
					</Label>
					<Textarea
						id="catatan_aduan"
						rows={4}
						value={catatan}
						onChange={(e) => setCatatan(e.target.value.slice(0, 1000))}
						placeholder={
							aksi === "DITOLAK"
								? "Contoh: Lokasi berada di luar wilayah RT 03, sudah diteruskan ke RT 04."
								: "Contoh: Sampah sudah diangkut petugas pada 30/08, jadwal rutin dikembalikan."
						}
					/>
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={onClose} className="h-11">
						Batal
					</Button>
					<Button
						onClick={submit}
						disabled={
							mutation.isPending ||
							(copy?.wajibCatatan === true && catatan.trim() === "")
						}
						variant={aksi === STATUS_ADUAN.DITOLAK ? "destructive" : "default"}
						className="h-11"
					>
						{mutation.isPending ? (
							<>
								<Loader2 className="size-4 animate-spin" /> Menyimpan…
							</>
						) : (
							copy?.cta
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
