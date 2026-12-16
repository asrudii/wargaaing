"use client";

import { zodResolver } from "@hookform/resolvers/zod";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { DetailSkeleton } from "@/components/shared/loading-skeletons";
import { NikMasked } from "@/components/shared/nik-masked";
import { Kosong } from "@/components/shared/state";
import { StatusBadge } from "@/components/shared/status-badge";
import { TanggalPicker } from "@/components/shared/tanggal-picker";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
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
import { useSetStatusTinggal, useWargaDetail } from "@/lib/queries/warga";
import {
	type StatusTinggalInput,
	statusTinggalSchema,
} from "@/lib/schemas/keluarga";
import { umur } from "@/lib/utils";

function Row({ label, value }: { label: string; value?: string }) {
	return (
		<div className="grid grid-cols-3 gap-2 border-b py-2 text-sm">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="col-span-2">{value || "—"}</dd>
		</div>
	);
}

/** Flow D dialog (§7.5): pengurus marks a warga Pindah/Meninggal. */
function StatusTinggalDialog({ id, version }: { id: string; version: string }) {
	const [open, setOpen] = useState(false);
	const mut = useSetStatusTinggal(id);
	const {
		register,
		handleSubmit,
		setValue,
		watch,
		formState: { errors },
	} = useForm<StatusTinggalInput>({
		resolver: zodResolver(statusTinggalSchema) as never,
		defaultValues: { status_tinggal: "Pindah", keterangan_status: "" },
	});

	const onSubmit = handleSubmit((data) => {
		mut.mutate(
			{ ...data, version },
			{
				onSuccess: () => {
					toast.success("Status tinggal diperbarui.");
					setOpen(false);
				},
				onError: (e) => {
					if (e instanceof ApiError && e.code === "CONFLICT") {
						toast.error("Data baru saja diubah orang lain. Muat ulang dulu.");
					} else {
						toast.error("Gagal menyimpan. Coba lagi.");
					}
				},
			},
		);
	});

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline">Tandai Pindah / Meninggal</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Perbarui Status Tinggal</DialogTitle>
					<DialogDescription>
						Warga diarsipkan (tidak aktif) tapi tetap tercatat. Aksi ini
						mengunci versi data terkini.
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={onSubmit} className="space-y-4">
					<div className="space-y-1">
						<Label>Status</Label>
						<Select
							value={watch("status_tinggal")}
							onValueChange={(v) =>
								setValue("status_tinggal", v as "Pindah" | "Meninggal")
							}
						>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="Pindah">Pindah</SelectItem>
								<SelectItem value="Meninggal">Meninggal</SelectItem>
							</SelectContent>
						</Select>
					</div>
					<div className="space-y-1">
						<Label>Tanggal</Label>
						<TanggalPicker
							value={watch("tanggal_status_tinggal") ?? ""}
							onChange={(iso) =>
								setValue("tanggal_status_tinggal", iso, {
									shouldValidate: true,
									shouldDirty: true,
								})
							}
							batasBawah={new Date(1900, 0, 1, 12)}
							invalid={!!errors.tanggal_status_tinggal}
						/>
						{errors.tanggal_status_tinggal && (
							<p className="text-destructive text-xs">
								{errors.tanggal_status_tinggal.message}
							</p>
						)}
					</div>
					<div className="space-y-1">
						<Label>Keterangan (opsional)</Label>
						<Textarea
							placeholder="mis. Pindah ke RT 05 Kel. Sukamaju"
							{...register("keterangan_status")}
						/>
					</div>
					<DialogFooter>
						<Button type="submit" disabled={mut.isPending}>
							{mut.isPending ? "Menyimpan…" : "Simpan"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Warga detail view + Flow D lifecycle action for pengurus. */
export function WargaDetail({
	id,
	canManage,
}: {
	id: string;
	canManage: boolean;
}) {
	const { data: w, isLoading, error } = useWargaDetail(id);
	const params = useSearchParams();
	// Only honor an internal same-origin path (guard against open-redirect).
	const dariRaw = params.get("dari") ?? "";
	const back = /^\/[a-zA-Z0-9/_-]*$/.test(dariRaw) ? dariRaw : "/warga";
	const backLabel =
		back === "/warga" ? "Kembali ke direktori" : "Kembali ke detail KK";

	if (isLoading) return <DetailSkeleton rows={8} />;
	if (error || !w)
		return (
			<div className="space-y-4">
				<TombolKembali href={back} label={backLabel} />
				<Kosong ikon="wargaX" judul="Data warga tidak ditemukan." />
			</div>
		);

	const age = umur(w.tanggal_lahir, new Date());

	return (
		// Kolom dibatasi: baris label/nilai isinya pendek, kalau direntang
		// selebar layar label dan nilainya terpisah jauh.
		<div className="max-w-3xl space-y-6">
			<TombolKembali href={back} label={backLabel} />
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<div className="flex items-center gap-2">
						<h1 className="font-semibold text-2xl">{w.nama_lengkap}</h1>
						<StatusBadge status={w.status_verifikasi} />
					</div>
					<p className="text-muted-foreground text-sm">
						<NikMasked nik={w.nik} /> · KK {w.no_kk}
					</p>
				</div>
				{canManage && w.is_aktif !== "FALSE" && (
					<div className="flex gap-2">
						<Button asChild variant="outline">
							<Link
								href={`/warga/${id}/edit${back !== "/warga" ? `?dari=${encodeURIComponent(back)}` : ""}`}
							>
								Edit
							</Link>
						</Button>
						<StatusTinggalDialog id={id} version={w.diperbarui_pada} />
					</div>
				)}
			</div>

			<dl>
				<Row label="Jenis Kelamin" value={w.jenis_kelamin} />
				<Row
					label="Tempat, Tgl Lahir"
					value={`${w.tempat_lahir}, ${w.tanggal_lahir}${
						age !== null ? ` (${age} th)` : ""
					}`}
				/>
				<Row label="Agama" value={w.agama} />
				<Row label="Pendidikan" value={w.pendidikan_terakhir} />
				<Row label="Pekerjaan" value={w.jenis_pekerjaan} />
				<Row label="Golongan Darah" value={w.golongan_darah} />
				<Row label="Status Kawin" value={w.status_perkawinan} />
				<Row label="Hubungan" value={w.status_hubungan_dalam_keluarga} />
				<Row label="Kewarganegaraan" value={w.kewarganegaraan} />
				<Row label="Status Tinggal" value={w.status_tinggal} />
				{w.status_tinggal === "Pindah" || w.status_tinggal === "Meninggal" ? (
					<>
						<Row label="Tanggal Status" value={w.tanggal_status_tinggal} />
						<Row label="Keterangan" value={w.keterangan_status} />
					</>
				) : null}
			</dl>
		</div>
	);
}
