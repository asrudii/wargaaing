"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { HpInput } from "@/components/shared/digits-input";
import { FormSkeleton } from "@/components/shared/loading-skeletons";
import { Galat } from "@/components/shared/state";
import { TanggalPicker } from "@/components/shared/tanggal-picker";
import { FormRtField, useFormRt } from "@/components/tenant/form-rt-field";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/api/client";
import { useUpdateWarga } from "@/lib/queries/keluarga";
import { useWargaDetail } from "@/lib/queries/warga";
import {
	AGAMA,
	GOLONGAN_DARAH_GROUPS,
	HUBUNGAN,
	KEWARGANEGARAAN,
	MAKS_NAMA,
	MAKS_NO_DOKUMEN,
	MAKS_TEMPAT,
	PENDIDIKAN,
	STATUS_KAWIN,
	type WargaUpdateInput,
	wargaUpdateSchema,
} from "@/lib/schemas/keluarga";

/**
 * Edit editable warga fields (§6.2). NOT optimistic (§5.3.2): a write can be
 * rejected by the server-side optimistic lock, so we show the real result.
 * On 409 we surface a "someone else edited" dialog and offer a reload.
 */
export function WargaEditForm({ id }: { id: string }) {
	const { data, isLoading, error, refetch } = useWargaDetail(id);
	const update = useUpdateWarga(id);
	const rt = useFormRt();
	const [conflict, setConflict] = useState<string | null>(null);
	// ?dari=/keluarga/{id} → setelah simpan kembali ke asal (detail KK),
	// bukan mentok di form dengan toast saja.
	const params = useSearchParams();
	const router = useRouter();
	const dariRaw = params.get("dari") ?? "";
	const back = /^\//.test(dariRaw) ? dariRaw : `/warga/${id}`;

	const form = useForm<WargaUpdateInput>({
		resolver: zodResolver(wargaUpdateSchema),
		defaultValues: {
			nama_lengkap: "",
			jenis_kelamin: "Laki-laki",
			tempat_lahir: "",
			tanggal_lahir: "",
			agama: "Islam",
			golongan_darah: "Tidak Tahu",
			status_perkawinan: "Belum Kawin",
		},
	});
	const { register, handleSubmit, formState, setValue, reset, watch } = form;

	// Seed the form once the warga loads.
	useEffect(() => {
		if (!data) return;
		// Radix Select renders BLANK when the value doesn't match an item
		// exactly. Rows written before the strict enum (scan/manual era)
		// can hold "perempuan", " Perempuan", etc. — canonicalize the two
		// values that matter (jenis_kelamin) instead of shipping a blank
		// select the user can't explain.
		const g = (data.jenis_kelamin ?? "").trim().toLowerCase();
		const jenisKelamin = g.startsWith("p") ? "Perempuan" : "Laki-laki";
		reset({
			nama_lengkap: data.nama_lengkap ?? "",
			jenis_kelamin: jenisKelamin,
			tempat_lahir: data.tempat_lahir ?? "",
			tanggal_lahir: data.tanggal_lahir ?? "",
			agama: (data.agama as WargaUpdateInput["agama"]) ?? "Islam",
			pendidikan_terakhir:
				(data.pendidikan_terakhir as WargaUpdateInput["pendidikan_terakhir"]) ??
				"Tidak/Belum Sekolah",
			jenis_pekerjaan: data.jenis_pekerjaan ?? "",
			golongan_darah:
				(data.golongan_darah as WargaUpdateInput["golongan_darah"]) ??
				"Tidak Tahu",
			status_perkawinan:
				(data.status_perkawinan as WargaUpdateInput["status_perkawinan"]) ??
				"Belum Kawin",
			status_hubungan_dalam_keluarga:
				(data.status_hubungan_dalam_keluarga as
					| WargaUpdateInput["status_hubungan_dalam_keluarga"]
					| undefined) ?? "Anak",
			kewarganegaraan:
				(data.kewarganegaraan as WargaUpdateInput["kewarganegaraan"]) ?? "WNI",
			no_paspor: data.no_paspor ?? "",
			no_kitas_kitap: data.no_kitas_kitap ?? "",
			nama_ayah: data.nama_ayah ?? "",
			nama_ibu: data.nama_ibu ?? "",
			no_telepon: data.no_telepon ?? "",
		});
	}, [data, reset]);

	if (isLoading) {
		return <FormSkeleton fields={8} />;
	}
	if (error || !data) {
		return (
			<Galat judul="Gagal memuat data warga." onCobaLagi={() => refetch()} />
		);
	}

	async function onSubmit(patch: WargaUpdateInput) {
		try {
			if (rt.isAggregate && !rt.locked && !rt.selected) {
				toast.error("Pilih RT terlebih dahulu.");
				return;
			}
			// Version from the page load. A stale token means someone really
			// edited meanwhile → real 409 (reload-first), not a false one (§8).
			const version = data?.diperbarui_pada ?? "";
			await update.mutateAsync({
				patch: { ...patch, rt: rt.selected },
				version,
			});
			// onSuccess mutation already invalidates ["warga"] + ["keluarga"].
			toast.success("Perubahan data warga tersimpan");
			router.push(back);
		} catch (e) {
			if (e instanceof ApiError && e.status === 409) {
				setConflict(e.message);
				return;
			}
			toast.error(
				e instanceof ApiError ? e.message : "Gagal menyimpan perubahan",
			);
		}
	}

	const errs = formState.errors;

	/** Small wrapper: labeled select for const-list options. */
	function SelectField({
		label,
		name,
		options,
	}: {
		label: string;
		name: keyof WargaUpdateInput;
		options: readonly string[];
	}) {
		const value = form.watch(name) as string | undefined;
		return (
			<div className="space-y-2">
				<Label>{label}</Label>
				<Select value={value} onValueChange={(v) => setValue(name, v as never)}>
					<SelectTrigger>
						<SelectValue placeholder={label} />
					</SelectTrigger>
					<SelectContent>
						{options.map((o) => (
							<SelectItem key={o} value={o}>
								{o}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		);
	}

	return (
		<>
			<form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
				<Card>
					<CardHeader>
						<CardTitle>Identitas</CardTitle>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="nama_lengkap">Nama Lengkap</Label>
							<Input
								id="nama_lengkap"
								placeholder="Sesuai KTP"
								{...register("nama_lengkap")}
								maxLength={MAKS_NAMA}
							/>
							{errs.nama_lengkap ? (
								<p className="text-destructive text-sm">
									{errs.nama_lengkap.message}
								</p>
							) : null}
						</div>
						<div className="space-y-2">
							<Label>Jenis Kelamin</Label>
							<Select
								value={form.watch("jenis_kelamin")}
								onValueChange={(v) =>
									setValue(
										"jenis_kelamin",
										v as WargaUpdateInput["jenis_kelamin"],
									)
								}
							>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="Laki-laki">Laki-laki</SelectItem>
									<SelectItem value="Perempuan">Perempuan</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="tempat_lahir">Tempat Lahir</Label>
							<Input
								id="tempat_lahir"
								placeholder="Contoh: Bandung"
								{...register("tempat_lahir")}
								maxLength={MAKS_TEMPAT}
							/>
							{errs.tempat_lahir ? (
								<p className="text-destructive text-sm">
									{errs.tempat_lahir.message}
								</p>
							) : null}
						</div>
						<div className="space-y-2">
							<Label htmlFor="tanggal_lahir">Tanggal Lahir</Label>
							<TanggalPicker
								id="tanggal_lahir"
								value={watch("tanggal_lahir") ?? ""}
								onChange={(iso) =>
									setValue("tanggal_lahir", iso, {
										shouldValidate: true,
										shouldDirty: true,
									})
								}
								invalid={!!errs.tanggal_lahir}
								describedBy={
									errs.tanggal_lahir ? "tanggal_lahir-err" : undefined
								}
							/>
							{errs.tanggal_lahir ? (
								<p id="tanggal_lahir-err" className="text-destructive text-sm">
									{errs.tanggal_lahir.message}
								</p>
							) : null}
						</div>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Data Dukcapil</CardTitle>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<SelectField label="Agama" name="agama" options={AGAMA} />
						<SelectField
							label="Pendidikan"
							name="pendidikan_terakhir"
							options={PENDIDIKAN}
						/>
						<div className="space-y-2">
							<Label htmlFor="jenis_pekerjaan">Pekerjaan</Label>
							<Input
								id="jenis_pekerjaan"
								placeholder="Contoh: Karyawan Swasta"
								{...register("jenis_pekerjaan")}
								maxLength={MAKS_NAMA}
							/>
							{errs.jenis_pekerjaan ? (
								<p className="text-destructive text-sm">
									{errs.jenis_pekerjaan.message}
								</p>
							) : null}
						</div>
						<SelectField
							label="Golongan Darah"
							name="golongan_darah"
							options={[
								...GOLONGAN_DARAH_GROUPS.tanpaRhesus,
								...GOLONGAN_DARAH_GROUPS.denganRhesus,
							]}
						/>
						<SelectField
							label="Status Perkawinan"
							name="status_perkawinan"
							options={STATUS_KAWIN}
						/>
						<SelectField
							label="Hubungan Keluarga"
							name="status_hubungan_dalam_keluarga"
							options={HUBUNGAN}
						/>
						<SelectField
							label="Kewarganegaraan"
							name="kewarganegaraan"
							options={KEWARGANEGARAAN}
						/>
						<div className="space-y-2">
							<Label htmlFor="no_paspor">No. Paspor</Label>
							<Input
								id="no_paspor"
								placeholder="Nomor paspor"
								{...register("no_paspor")}
								maxLength={MAKS_NO_DOKUMEN}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="no_kitas_kitap">No. KITAS/KITAP</Label>
							<Input
								id="no_kitas_kitap"
								placeholder="Nomor KITAS/KITAP"
								{...register("no_kitas_kitap")}
								maxLength={MAKS_NO_DOKUMEN}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="nama_ayah">Nama Ayah</Label>
							<Input
								id="nama_ayah"
								placeholder="Nama ayah"
								{...register("nama_ayah")}
								maxLength={MAKS_NAMA}
							/>
							{errs.nama_ayah ? (
								<p className="text-destructive text-sm">
									{errs.nama_ayah.message}
								</p>
							) : null}
						</div>
						<div className="space-y-2">
							<Label htmlFor="nama_ibu">Nama Ibu</Label>
							<Input
								id="nama_ibu"
								placeholder="Nama ibu"
								{...register("nama_ibu")}
								maxLength={MAKS_NAMA}
							/>
							{errs.nama_ibu ? (
								<p className="text-destructive text-sm">
									{errs.nama_ibu.message}
								</p>
							) : null}
						</div>
						<div className="space-y-2">
							<Label htmlFor="no_telepon">No. Telepon</Label>
							<HpInput
								id="no_telepon"
								placeholder="08xxxxxxxxxx"
								{...register("no_telepon")}
							/>
						</div>
					</CardContent>
				</Card>
				<FormRtField rt={rt} />
				<div className="flex gap-3">
					<Button
						type="submit"
						disabled={
							formState.isSubmitting ||
							update.isPending ||
							(rt.isAggregate && !rt.locked && !rt.selected)
						}
					>
						{formState.isSubmitting || update.isPending
							? "Menyimpan..."
							: "Simpan Perubahan"}
					</Button>
				</div>
			</form>
			<AlertDialog
				open={conflict != null}
				onOpenChange={(o) => !o && setConflict(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Data baru saja diubah</AlertDialogTitle>
						<AlertDialogDescription>
							{conflict ??
								"Data ini baru saja diubah oleh orang lain. Muat ulang untuk melihat perubahan terbaru."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogAction
							onClick={() => {
								setConflict(null);
								refetch();
							}}
						>
							Muat Ulang
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
