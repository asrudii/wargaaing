"use client";

import { Check, Copy, Eye, MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Peringatan } from "@/components/shared/state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { KeluargaRow } from "@/lib/queries/keluarga";
import { useVerifikasiMutation } from "@/lib/queries/verifikasi";

const PRESETS = [
	"Foto KK tidak terbaca",
	"NIK tidak sesuai",
	"Ada anggota keluarga yang belum diisi",
];

/**
 * Inline verify / request-changes controls for one pending KK. Used both in
 * the register's "Perlu Verifikasi" tab (with a summary header + detail link)
 * and on the KK detail page (buttons only, header suppressed).
 *
 * onDone fires after a successful action so the detail page can refresh.
 */
export function VerifikasiCard({
	kk,
	showDetailLink = false,
	headerless = false,
	onDone,
}: {
	kk: KeluargaRow;
	showDetailLink?: boolean;
	headerless?: boolean;
	onDone?: () => void;
}) {
	const mutation = useVerifikasiMutation();
	const [catatan, setCatatan] = useState("");
	const [open, setOpen] = useState(false);
	// Tautan perbaikan dikembalikan server saat aksi "perbaikan" berhasil: warga
	// tidak punya akun, jadi pengurus yang meneruskan tautan ini (WhatsApp).
	const [tautan, setTautan] = useState<string | null>(null);

	const buttons = (
		<div
			className={
				headerless ? "flex flex-wrap gap-2" : "mt-3 flex flex-wrap gap-2"
			}
		>
			{showDetailLink ? (
				<Button asChild size="sm" variant="ghost">
					<Link href={`/keluarga/${kk.id_keluarga}`}>
						<Eye className="size-4" /> Lihat Detail
					</Link>
				</Button>
			) : null}
			<Button
				size="sm"
				disabled={mutation.isPending}
				onClick={() =>
					mutation.mutate(
						{ id: kk.id_keluarga, aksi: "verifikasi" },
						{
							onSuccess: () => {
								toast.success("KK terverifikasi");
								onDone?.();
							},
						},
					)
				}
			>
				<Check className="size-4" /> Verifikasi
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger asChild>
					<Button size="sm" variant="outline" disabled={mutation.isPending}>
						<MessageSquareWarning className="size-4" /> Minta Perbaikan
					</Button>
				</DialogTrigger>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Minta Perbaikan</DialogTitle>
					</DialogHeader>
					<div className="space-y-3">
						<div className="flex flex-wrap gap-2">
							{PRESETS.map((p) => (
								<Button
									key={p}
									type="button"
									size="sm"
									variant="secondary"
									onClick={() => setCatatan(p)}
								>
									{p}
								</Button>
							))}
						</div>
						<div className="space-y-1.5">
							<Label htmlFor={`catatan-${kk.id_keluarga}`}>
								Catatan (wajib)
							</Label>
							<Textarea
								id={`catatan-${kk.id_keluarga}`}
								value={catatan}
								onChange={(e) => setCatatan(e.target.value)}
								placeholder="Jelaskan apa yang perlu diperbaiki…"
							/>
						</div>
					</div>
					<DialogFooter>
						<Button
							disabled={mutation.isPending || catatan.trim().length === 0}
							onClick={() =>
								mutation.mutate(
									{
										id: kk.id_keluarga,
										aksi: "perbaikan",
										catatan: catatan.trim(),
									},
									{
										onSuccess: (data) => {
											toast.success("Permintaan perbaikan dikirim");
											setOpen(false);
											setCatatan("");
											setTautan(data?.tautan ?? null);
											onDone?.();
										},
									},
								)
							}
						>
							Kirim
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);

	const kotak = tautan ? (
		<Peringatan className="mt-3 space-y-1.5">
			<p className="text-sm font-medium">
				Kirim tautan ini ke warga (WhatsApp). Tautan berlaku sampai warga
				mengirim perbaikan.
			</p>
			<div className="flex gap-2">
				<Input
					readOnly
					value={tautan}
					placeholder="Tautan perbaikan"
					className="text-xs"
				/>
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={() => {
						navigator.clipboard?.writeText(tautan).then(
							() => toast.success("Tautan disalin"),
							() => toast.error("Gagal menyalin tautan"),
						);
					}}
				>
					<Copy className="size-4" /> Salin
				</Button>
			</div>
		</Peringatan>
	) : null;

	if (headerless) {
		return (
			<>
				{buttons}
				{kotak}
			</>
		);
	}

	return (
		<div className="rounded-lg border p-4">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0">
					<p className="font-medium">{kk.nama_kepala_keluarga}</p>
					<p className="text-muted-foreground text-sm">
						No. KK {kk.no_kk} · {kk.alamat} · {kk.jumlah_anggota} anggota
					</p>
				</div>
				<StatusBadge status={kk.status_verifikasi} />
			</div>
			{buttons}
			{kotak}
		</div>
	);
}
