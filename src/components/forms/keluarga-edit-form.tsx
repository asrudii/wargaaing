"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { HpInput } from "@/components/shared/digits-input";
import { Field } from "@/components/shared/field";
import { FormSkeleton } from "@/components/shared/loading-skeletons";
import { Galat } from "@/components/shared/state";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/api/client";
import { useKeluargaDetail, useUpdateKeluarga } from "@/lib/queries/keluarga";
import {
	type KeluargaUpdateInput,
	keluargaUpdateSchema,
	MAKS_ALAMAT,
	MAKS_NAMA,
	STATUS_RUMAH,
} from "@/lib/schemas/keluarga";

/**
 * Edit editable KK fields (§6.1). NOT optimistic (§5.3.2): a write can be
 * rejected by the server-side optimistic lock, so we show the real result.
 * On 409 we surface a "someone else edited" dialog and offer a reload.
 *
 * ponytail: edits KK-level fields only. add per-warga field edit
 * (pendidikan/pekerjaan/gol darah/WNA) when the warga detail page lands (M4).
 */
export function KeluargaEditForm({ id }: { id: string }) {
	const { data, isLoading, error, refetch } = useKeluargaDetail(id);
	const update = useUpdateKeluarga(id);
	const rt = useFormRt();
	const [conflict, setConflict] = useState<string | null>(null);

	const form = useForm<KeluargaUpdateInput>({
		resolver: zodResolver(keluargaUpdateSchema),
		defaultValues: {
			alamat: "",
			blok_gang: "",
			status_kepemilikan_rumah: "Milik Sendiri",
			no_telepon_kk: "",
			email_kk: "",
		},
	});
	const { register, handleSubmit, formState, setValue, watch, reset } = form;

	// Seed the form once the KK loads.
	useEffect(() => {
		if (!data) return;
		reset({
			alamat: data.alamat ?? "",
			blok_gang: data.blok_gang ?? "",
			status_kepemilikan_rumah:
				(data.status_kepemilikan_rumah as KeluargaUpdateInput["status_kepemilikan_rumah"]) ??
				"Milik Sendiri",
			no_telepon_kk: data.no_telepon_kk ?? "",
			email_kk: data.email_kk ?? "",
		});
	}, [data, reset]);

	if (isLoading) {
		return <FormSkeleton fields={6} />;
	}
	if (error || !data) {
		return <Galat judul="Gagal memuat data KK." onCobaLagi={() => refetch()} />;
	}

	async function onSubmit(patch: KeluargaUpdateInput) {
		try {
			if (rt.isAggregate && !rt.locked && !rt.selected) {
				toast.error("Pilih RT terlebih dahulu.");
				return;
			}
			// Version from the page load. A token stale because someone else
			// edited meanwhile is a REAL 409 (reload-first), not a false one —
			// the edge no longer intercepts x-expected-version (§8). Skipping
			// the pre-submit GET halves the requests per save.
			const version = data?.diperbarui_pada ?? "";
			await update.mutateAsync({
				patch: { ...patch, rt: rt.selected },
				// Optimistic-lock token: the version we just read (§8).
				version,
			});
			// onSuccess mutation already invalidates ["keluarga"], which
			// refetches this detail — no manual refetch needed here.
			toast.success("Perubahan KK tersimpan");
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

	return (
		<>
			<form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
				<Card>
					<CardHeader>
						<CardTitle>Edit Data Keluarga</CardTitle>
						<p className="text-muted-foreground text-sm">
							No. KK {data.no_kk} · {data.nama_kepala_keluarga}
						</p>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						{!rt.locked && <FormRtField rt={rt} className="sm:col-span-2" />}
						<Field
							label="Alamat"
							required
							error={errs.alamat?.message}
							className="sm:col-span-2"
						>
							<Input
								placeholder="Contoh: Kp. Cikalong No. 12"
								maxLength={MAKS_ALAMAT}
								{...register("alamat")}
							/>
						</Field>
						<Field label="Blok / Gang">
							<Input
								placeholder="Contoh: Blok C / Gang 3"
								{...register("blok_gang")}
								maxLength={MAKS_NAMA}
							/>
						</Field>
						<Field label="No. Telepon KK" error={errs.no_telepon_kk?.message}>
							<HpInput
								inputMode="tel"
								placeholder="08xxxxxxxxxx"
								{...register("no_telepon_kk")}
							/>
						</Field>
						<Field label="Email KK" error={errs.email_kk?.message}>
							<Input
								type="email"
								placeholder="nama@email.com"
								{...register("email_kk")}
							/>
						</Field>
						<Field
							label="Status Kepemilikan Rumah"
							required
							error={errs.status_kepemilikan_rumah?.message}
						>
							{(a11y) => (
								<Select
									value={watch("status_kepemilikan_rumah")}
									onValueChange={(v) =>
										setValue(
											"status_kepemilikan_rumah",
											v as KeluargaUpdateInput["status_kepemilikan_rumah"],
										)
									}
								>
									<SelectTrigger {...a11y}>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{STATUS_RUMAH.map((o) => (
											<SelectItem key={o} value={o}>
												{o}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</Field>
					</CardContent>
				</Card>

				<Button
					type="submit"
					disabled={
						// isSubmitting covers the whole async onSubmit incl. the
						// pre-submit refetch — isPending alone leaves a gap where a
						// second click sends a stale If-Match → false 409 (§8).
						formState.isSubmitting ||
						update.isPending ||
						(rt.isAggregate && !rt.locked && !rt.selected)
					}
					className="w-full"
				>
					{update.isPending ? "Menyimpan…" : "Simpan Perubahan"}
				</Button>
			</form>

			<AlertDialog open={conflict !== null}>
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
