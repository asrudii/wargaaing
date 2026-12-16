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
import { type SuratRow, useSuratDecision } from "@/lib/queries/surat";

export type AksiSurat = "DISETUJUI" | "DITOLAK" | "DIBATALKAN";

const COPY: Record<
	AksiSurat,
	{ title: string; desc: string; cta: string; wajibCatatan: boolean }
> = {
	DISETUJUI: {
		title: "Setujui permohonan surat",
		desc: "Nomor surat akan dialokasikan sekarang dan warga bisa langsung mencetak. Cetakan tetap perlu tanda tangan dan cap kamu.",
		cta: "Setujui & Terbitkan Nomor",
		wajibCatatan: false,
	},
	DITOLAK: {
		title: "Tolak permohonan",
		desc: "Jelaskan alasannya — warga akan membaca catatan ini di halaman cek status.",
		cta: "Tolak Permohonan",
		wajibCatatan: true,
	},
	DIBATALKAN: {
		title: "Batalkan surat",
		desc: "Surat yang sudah terbit akan ditandai tidak berlaku, termasuk di halaman verifikasi QR.",
		cta: "Batalkan Surat",
		wajibCatatan: true,
	},
};

/**
 * Dialog keputusan surat. Catatan wajib untuk tolak/batalkan (dijaga juga di
 * server) — keputusan negatif tanpa alasan membuat warga datang bertanya lagi,
 * yang justru masalah yang mau dihilangkan.
 */
export function SuratAksiDialog({
	surat,
	aksi,
	onClose,
}: {
	surat: SuratRow | null;
	aksi: AksiSurat | null;
	onClose: () => void;
}) {
	const [catatan, setCatatan] = useState("");
	const mutation = useSuratDecision();
	const open = Boolean(surat && aksi);
	const copy = aksi ? COPY[aksi] : null;

	function submit() {
		if (!surat || !aksi || !copy) return;
		if (copy.wajibCatatan && catatan.trim() === "") return;
		mutation.mutate(
			{
				id: surat.id_surat,
				status_surat: aksi,
				catatan_pengurus: catatan.trim(),
			},
			{
				onSuccess: (res) => {
					const nomor = (res as { nomor_surat?: string })?.nomor_surat;
					toast.success(
						aksi === "DISETUJUI" && nomor
							? `Surat disetujui — nomor ${nomor}`
							: `Permohonan ${surat.nomor_tiket} → ${aksi}`,
					);
					setCatatan("");
					onClose();
				},
				onError: (e) => {
					toast.error(
						e instanceof ApiError ? e.message : "Gagal memperbarui surat.",
					);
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
						{surat
							? `${surat.jenis_surat} — ${surat.nama_pemohon}. ${copy?.desc}`
							: copy?.desc}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-1.5">
					<Label htmlFor="catatan_surat">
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
						id="catatan_surat"
						rows={4}
						value={catatan}
						onChange={(e) => setCatatan(e.target.value.slice(0, 500))}
						placeholder={
							aksi === "DISETUJUI"
								? "Opsional: pesan tambahan untuk warga."
								: "Contoh: Alamat pada data KK belum diperbarui, mohon perbaiki dulu."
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
						variant={aksi === "DISETUJUI" ? "default" : "destructive"}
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
