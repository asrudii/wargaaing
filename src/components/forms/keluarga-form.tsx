"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import {
	PilihRt,
	perluPilihRt,
	rtEfektif,
	useDaftarRt,
	withRt,
} from "@/components/forms/pilih-rt";
import { ScanKk } from "@/components/forms/scan-kk";
import { DigitsInput, HpInput } from "@/components/shared/digits-input";
import { Field } from "@/components/shared/field";
import { Galat, GalatForm, Peringatan } from "@/components/shared/state";
import { TanggalPicker } from "@/components/shared/tanggal-picker";
import { FormRtField, useFormRt } from "@/components/tenant/form-rt-field";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { kunciDraft, useDraft } from "@/lib/hooks/use-draft";
import { enqueueSubmit } from "@/lib/offline-queue";
import {
	AGAMA,
	type GOLONGAN_DARAH,
	GOLONGAN_DARAH_GROUPS,
	HUBUNGAN,
	KEWARGANEGARAAN,
	type KeluargaCreateForm,
	type KeluargaCreateInput,
	keluargaCreateSchema,
	MAKS_ALAMAT,
	MAKS_NAMA,
	MAKS_NO_DOKUMEN,
	MAKS_TEMPAT,
	PENDIDIKAN,
	STATUS_KAWIN,
	STATUS_RUMAH,
} from "@/lib/schemas/keluarga";
import { firstIncompleteStep } from "@/lib/services/keluarga-draft";
import { nikWarning } from "@/lib/services/nik";

const emptyAnggota = {
	nik: "",
	nama_lengkap: "",
	jenis_kelamin: "Laki-laki" as const,
	tempat_lahir: "",
	tanggal_lahir: "",
	agama: "Islam" as const,
	pendidikan_terakhir: "SLTA/Sederajat" as const,
	jenis_pekerjaan: "",
	golongan_darah: "Tidak Tahu" as const,
	status_perkawinan: "Belum Kawin" as const,
	status_hubungan_dalam_keluarga: "Anak" as const,
	kewarganegaraan: "WNI" as const,
	no_paspor: "",
	no_kitas_kitap: "",
	nama_ayah: "",
	nama_ibu: "",
	no_telepon: "",
};

const DEFAULTS: KeluargaCreateForm = {
	no_kk: "",
	alamat: "",
	blok_gang: "",
	status_kepemilikan_rumah: "Milik Sendiri",
	no_telepon_kk: "",
	email_kk: "",
	consent_pdp: false as unknown as true,
	anggota: [
		{ ...emptyAnggota, status_hubungan_dalam_keluarga: "Kepala Keluarga" },
	],
};

const STEPS = ["Data Keluarga", "Anggota Keluarga", "Review"] as const;
const DRAFT_KEY = "erte:draft:keluarga-baru";

type Mode = null | "manual" | "ai";

export function KeluargaForm({
	aiEnabled = false,
	endpoint = "/api/v1/keluarga",
	publicMode = false,
	onDone,
	hideRt = false,
	noAi = false,
	draftKey,
	draftScope,
	defaultValues,
	onSubmitOverride,
	submitPending,
	submitError,
}: {
	aiEnabled?: boolean;
	/** Where to POST. Defaults to the authenticated endpoint. */
	endpoint?: string;
	/** Public self-service: no auth, no draft router.push; show a thank-you. */
	publicMode?: boolean;
	/**
	 * Called after a successful submit (public mode uses it for the thanks
	 * view). Menerima RT/RW yang benar-benar dipakai, supaya pesan sukses tidak
	 * menyebut RT dari env build-time.
	 */
	onDone?: (wilayah?: { rt: string; rw: string }) => void;
	/** Sembunyikan pemilihan RT (dipakai halaman perbaikan: RT ikut tautan). */
	hideRt?: boolean;
	/** Matikan mode scan AI (perbaikan data: tidak perlu unggah ulang KK). */
	noAi?: boolean;
	/** Kunci draft khusus, mis. per tautan perbaikan. */
	draftKey?: string;
	/**
	 * Scope penyimpanan draft (biasanya `scopeDraft(session.user.email)` dari
	 * halaman server, jadi tersedia SINKRON pada render pertama).
	 *
	 * Tanpa ini, kunci draft GLOBAL: di perangkat yang dipakai bergantian,
	 * pengurus berikutnya membuka form dan melihat draft PII pengurus
	 * sebelumnya. `draftKey` (kalau ada) menang atas ini.
	 *
	 * Sumbernya sengaja dari SERVER, bukan dari state klien yang async: kalau
	 * scope-nya terlambat diketahui, kunci berganti di tengah pengisian dan
	 * draft pengguna sendiri bisa terbuang.
	 */
	draftScope?: string;
	/** Nilai awal (pra-isi dari data yang sekarang). */
	defaultValues?: Partial<KeluargaCreateForm>;
	/**
	 * Ganti tujuan kirim. Dipakai halaman perbaikan: muatannya sama, tapi
	 * dikirim ke endpoint publik bertoken, bukan ke /api/v1/keluarga.
	 */
	onSubmitOverride?: (payload: KeluargaCreateInput) => void;
	submitPending?: boolean;
	submitError?: string | null;
}) {
	const router = useRouter();
	const qc = useQueryClient();
	// noAi: halaman perbaikan tidak perlu scan KK lagi — langsung ke form.
	const ai = aiEnabled && !noAi;
	const [mode, setMode] = useState<Mode>(ai ? null : "manual");
	// Anti-spam for the public form (§7.3): honeypot + open timestamp, sent
	// alongside the payload and enforced server-side. Humans never see _hp.
	const [openedAt] = useState(() => Date.now());
	const [honeypot, setHoneypot] = useState("");
	// Draft memuat PII warga (NIK/KK) → kuncinya WAJIB dipisah per akun, supaya
	// pengguna berikutnya di perangkat yang sama tidak melihat draft sebelumnya.
	// `draftKey` (per-tautan perbaikan) menang; `draftScope` datang dari halaman
	// server sehingga sudah tersedia pada render pertama.
	const KEY = draftKey ?? kunciDraft(DRAFT_KEY, draftScope);
	const BASE = { ...DEFAULTS, ...(defaultValues ?? {}) };
	const [draft, setDraft, clearDraft, draftLoaded] =
		useDraft<KeluargaCreateForm>(KEY, BASE);
	const [step, setStep, , stepLoaded] = useDraft<number>(`${KEY}:step`, 0);

	const form = useForm<KeluargaCreateForm>({
		resolver: zodResolver(keluargaCreateSchema),
		defaultValues: BASE,
	});
	const { register, control, handleSubmit, formState, setValue, watch, reset } =
		form;
	const { fields, append, remove } = useFieldArray({
		control,
		name: "anggota",
	});
	const rt = useFormRt(publicMode || hideRt ? { skip: true } : undefined);
	// Mode publik: RT dipilih DI DALAM form (step pertama, dalam card) —
	// disamakan dengan dashboard. Satu RT terdaftar -> otomatis terpilih.
	const pubDaftar = useDaftarRt(
		publicMode && !hideRt ? undefined : { skip: true },
	);
	const [pubPilih, setPubPilih, , pubRtLoaded] = useDraft<string>(
		kunciDraft(`${DRAFT_KEY}:rt`, draftScope),
		"",
	);
	// hideRt (perbaikan): RT sudah ditentukan tautan, tidak dipilih di form.
	const activeRt = hideRt
		? rt.selected || "tautan"
		: publicMode
			? rtEfektif(pubDaftar, pubPilih)
			: rt.selected;
	const [rtBlocked, setRtBlocked] = useState(false);
	// Wilayah yang dipakai form, untuk pesan sukses pendaftaran publik: RT dari
	// pilihan warga, RW dari baris RT itu (bukan dari env build-time).
	const wilayahDipakai = useMemo(() => {
		const baris = (pubDaftar ?? []).find((x) => x.id_rt === activeRt);
		return { rt: activeRt, rw: baris?.rw ?? "" };
	}, [pubDaftar, activeRt]);

	// Rehydrate the form once the draft has loaded from localStorage, then clamp
	// the step: a resumed draft must never land on Review with required fields
	// empty. The two localStorage keys are written independently and can drift
	// out of sync (quota error on one write, a hand-edited value, an older
	// draft shape), so the step is treated as a hint and re-derived from data.
	// Waits for BOTH hydrations — reset() on the first render would seed
	// DEFAULTS and wipe the stored draft on the next debounced save.
	const seeded = useRef(false);
	useEffect(() => {
		if (seeded.current || !draftLoaded || !stepLoaded) return;
		seeded.current = true;
		reset(draft);
		const incomplete = firstIncompleteStep(draft);
		if (incomplete !== null && step > incomplete) setStep(incomplete);
	}, [draftLoaded, stepLoaded, draft, step, reset, setStep]);

	// RT kini bagian dari step 0: draft lama (sebelum RT berada di dalam form)
	// yang resume ke step > 0 tanpa RT tersimpan harus kembali ke step 0.
	// Non-publik tak perlu — RT datang dari sesi/switcher, dan gate next()
	// tetap menjaga step 0.
	//
	// Penandanya `perluPilihRt`, BUKAN `!pubPilih`. Di instalasi satu RT,
	// pemilih disembunyikan sehingga `pubPilih` memang tetap kosong — memakai
	// `!pubPilih` di sini mengembalikan warga ke langkah 1 setiap kali menekan
	// Lanjut, tanpa pesan apa pun (form /daftar-kk macet total).
	useEffect(() => {
		if (
			publicMode &&
			!hideRt &&
			seeded.current &&
			pubRtLoaded &&
			step > 0 &&
			perluPilihRt(pubDaftar, pubPilih)
		) {
			setStep(0);
		}
	}, [publicMode, pubRtLoaded, pubPilih, pubDaftar, step, setStep, hideRt]);

	// Persist every change to the draft (debounced inside useDraft). Gated on the
	// seeding effect above: saving before hydration finishes would overwrite the
	// stored draft with DEFAULTS.
	const all = watch();
	// biome-ignore lint/correctness/useExhaustiveDependencies: serialized snapshot is the intended trigger; setDraft is stable
	useEffect(() => {
		if (!seeded.current) return;
		setDraft(all);
	}, [JSON.stringify(all)]);

	const mutation = useMutation({
		mutationFn: async (data: KeluargaCreateInput) => {
			// Halaman perbaikan mengirim ke endpoint bertoken lewat callback —
			// alur RT/honeypot di bawah tidak berlaku di sana.
			if (onSubmitOverride) {
				onSubmitOverride(data);
				return { id_keluarga: "", status_verifikasi: "MENUNGGU" };
			}
			// RT wajib sebelum kirim: publik memilih di dalam form, pengurus
			// lewat field/switcher — tanpa RT data tak punya tujuan.
			if (!activeRt) {
				throw new Error("Pilih RT terlebih dahulu.");
			}
			let res: Response;
			const url = withRt(endpoint, activeRt);
			try {
				res = await fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(
						publicMode ? { ...data, _hp: honeypot, _t: openedAt } : data,
					),
				});
			} catch {
				// Network unreachable (HP offline / flaky signal): park it and
				// let the flusher retry when connectivity returns.
				// `rt` WAJIB ikut: antrean mem-pin tenant di URL-nya sendiri,
				// supaya KK tidak mendarat di RT yang sedang login saat flush.
				enqueueSubmit({
					endpoint,
					rt: activeRt,
					payload: data,
					label: `KK ${data.no_kk || "(tanpa nomor)"}`,
				});
				const err = new Error("offline") as Error & { queued?: boolean };
				err.queued = true;
				throw err;
			}
			const body = await res.json();
			if (!res.ok) {
				throw new Error(body?.error?.message ?? "Gagal menyimpan data");
			}
			// Endpoint pengurus membalas { row, daftar } dengan daftar SEGAR.
			// Halaman publik bertoken tidak memakai bentuk itu — ambil `row`
			// kalau ada, kalau tidak pakai payload apa adanya.
			const payload = body.data as {
				row?: { id_keluarga: string; status_verifikasi: string };
				daftar?: unknown;
			};
			return {
				row:
					payload?.row ??
					(payload as { id_keluarga: string; status_verifikasi: string }),
				daftar: payload?.daftar,
			};
		},
		onSuccess: ({ row, daftar }) => {
			clearDraft();
			// Daftar segar dari respons ditulis langsung ke cache: KK yang baru
			// ditambah langsung tampil tanpa menunggu refetch. Mode "Semua RT"
			// (rt = "") dilewati karena cache-nya gabungan lintas-RT.
			if (activeRt && Array.isArray(daftar)) {
				qc.setQueryData(["keluarga", "list", activeRt], daftar);
			}
			// Pengurus baru saja menambah KK — segarkan daftar + dashboard.
			qc.invalidateQueries({ queryKey: ["keluarga"] });
			qc.invalidateQueries({ queryKey: ["warga"] });
			qc.invalidateQueries({ queryKey: ["dashboard"] });
			if (publicMode) {
				onDone?.(wilayahDipakai);
				return;
			}
			toast.success(
				row?.status_verifikasi === "TERVERIFIKASI"
					? "KK tersimpan dan terverifikasi"
					: "KK terkirim, menunggu verifikasi pengurus",
			);
			router.push("/dashboard");
		},
		onError: (e: Error & { queued?: boolean }) => {
			if (e.queued) {
				clearDraft();
				toast.success(
					"Tidak ada koneksi — data disimpan di HP dan akan otomatis terkirim saat online.",
					{ duration: 6000 },
				);
				if (publicMode) onDone?.(wilayahDipakai);
				else router.push("/dashboard");
				return;
			}
			toast.error(e.message);
		},
	});

	// Halaman perbaikan memakai mutasi sendiri; tombol harus tahu keduanya.
	const claimPending = submitPending ?? false;
	const errs = formState.errors;

	// Recomputed from the live values (not just the resumed draft) so the guard
	// stays honest if a field is cleared after reaching Review.
	const incompleteStep = step === 2 ? firstIncompleteStep(all) : null;

	/** Merge AI-extracted values into the form, keeping defaults for gaps. */
	function applyExtract(values: Partial<KeluargaCreateForm>) {
		const current = form.getValues();
		reset({
			...current,
			...values,
			anggota: values.anggota?.length
				? (values.anggota as KeluargaCreateForm["anggota"])
				: current.anggota,
		});
		setMode("manual");
		setStep(0);
	}

	// Mode picker: shown only when AI is enabled and no mode chosen yet.
	if (mode === null) {
		return (
			<div className="space-y-4">
				<p className="text-sm text-muted-foreground">
					Pilih cara mengisi data keluarga:
				</p>
				<div className="grid gap-4 sm:grid-cols-2">
					<Card
						className="cursor-pointer transition-colors hover:border-primary/50"
						onClick={() => setMode("manual")}
					>
						<CardContent className="space-y-2 p-5">
							<div className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground">
								<Plus className="size-5" />
							</div>
							<p className="font-medium">Isi Manual</p>
							<p className="text-sm text-muted-foreground">
								Ketik semua data lewat form bertahap.
							</p>
						</CardContent>
					</Card>
					<Card
						className="cursor-pointer transition-colors hover:border-primary/50"
						onClick={() => setMode("ai")}
					>
						<CardContent className="space-y-2 p-5">
							<div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
								<Sparkles className="size-5" />
							</div>
							<p className="font-medium">Isi Otomatis dari Foto</p>
							<p className="text-sm text-muted-foreground">
								Cukup foto Kartu Keluarga, form terisi sendiri. Wajib diperiksa
								sebelum simpan.
							</p>
						</CardContent>
					</Card>
				</div>
			</div>
		);
	}

	// AI mode: show scanner first; on extract we flip to the (prefilled) form.
	if (mode === "ai") {
		return (
			<div className="space-y-4">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={() => setMode(null)}
				>
					<ArrowLeft className="size-4" /> Ganti cara
				</Button>
				<ScanKk onExtract={applyExtract} rt={activeRt} />
			</div>
		);
	}

	/** Validate only the current step's fields before advancing. */
	async function next() {
		const fieldsByStep: (keyof KeluargaCreateForm)[][] = [
			[
				"no_kk",
				"alamat",
				"blok_gang",
				"status_kepemilikan_rumah",
				"no_telepon_kk",
				"email_kk",
			],
			["anggota"],
			["consent_pdp"],
		];
		// Gerbang langkah pertama: RT wajib dipilih sebelum boleh lanjut.
		// Lewati saat perbaikan — RT datang dari tautan, bukan pilihan warga.
		if (step === 0 && !activeRt && !hideRt) {
			setRtBlocked(true);
			return;
		}
		const ok = await form.trigger(fieldsByStep[step] as never);
		if (ok) setStep(Math.min(step + 1, STEPS.length - 1));
	}

	return (
		<form
			className="space-y-6"
			onSubmit={handleSubmit((d) =>
				mutation.mutate(d as unknown as KeluargaCreateInput),
			)}
		>
			<Stepper step={step} />

			{/* Legend for the asterisks, stated once instead of per field. */}
			<p className="text-muted-foreground text-xs">
				Kolom bertanda <span className="text-destructive">*</span> wajib diisi.
			</p>

			{/* When AI is available, let the user return to the method picker
			    ("pilih cara lagi") — mirrors the "Ganti cara" button in AI mode. */}
			{aiEnabled && !publicMode ? (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="-mt-2 -ml-2"
					onClick={() => {
						setMode(null);
						setStep(0);
					}}
				>
					<ArrowLeft className="size-4" /> Pilih cara lagi
				</Button>
			) : null}

			{/* Honeypot: hidden from humans, tempting to bots. Server drops any
			    submission where this is filled. aria-hidden + tabIndex keeps it
			    away from screen readers and keyboard users. */}
			{publicMode ? (
				<input
					type="text"
					name="_hp"
					tabIndex={-1}
					autoComplete="off"
					aria-hidden="true"
					value={honeypot}
					onChange={(e) => setHoneypot(e.target.value)}
					className="absolute left-[-9999px] h-0 w-0 opacity-0"
				/>
			) : null}

			{step === 0 ? (
				<Card>
					<CardHeader>
						<CardTitle>Data Keluarga</CardTitle>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<GalatForm pesan={submitError} className="sm:col-span-2" />
						{hideRt ? null : publicMode ? (
							<div className="sm:col-span-2">
								<PilihRt
									daftar={pubDaftar}
									value={pubPilih}
									onChange={(v) => {
										setPubPilih(v);
										setRtBlocked(false);
									}}
									error={rtBlocked ? "Pilih RT dulu untuk lanjut." : undefined}
								/>
							</div>
						) : !rt.locked ? (
							<div className="sm:col-span-2">
								<FormRtField
									rt={{
										...rt,
										setSelected: (v) => {
											rt.setSelected(v);
											setRtBlocked(false);
										},
									}}
									error={rtBlocked ? "Pilih RT dulu untuk lanjut." : undefined}
								/>
							</div>
						) : null}
						<Field label="No. KK" required error={errs.no_kk?.message}>
							<DigitsInput
								placeholder="16 digit angka"
								{...register("no_kk")}
							/>
						</Field>
						<Field label="No. Telepon KK" error={errs.no_telepon_kk?.message}>
							<HpInput
								placeholder="081234567890"
								inputMode="tel"
								{...register("no_telepon_kk")}
							/>
						</Field>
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
											v as KeluargaCreateInput["status_kepemilikan_rumah"],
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
			) : null}

			{step === 1 ? (
				<div className="space-y-4">
					<div className="flex items-center justify-between">
						<h2 className="font-semibold text-lg">Anggota Keluarga</h2>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								// Siblings share parents — seed from the last member (§7.2).
								const last = watch(`anggota.${fields.length - 1}`);
								append({
									...emptyAnggota,
									nama_ayah: last?.nama_ayah ?? "",
									nama_ibu: last?.nama_ibu ?? "",
								});
							}}
						>
							<Plus className="size-4" /> Tambah Anggota
						</Button>
					</div>
					{typeof errs.anggota?.message === "string" ? (
						<p className="text-destructive text-sm">{errs.anggota.message}</p>
					) : null}

					{fields.map((f, i) => (
						<AnggotaCard
							key={f.id}
							index={i}
							canRemove={fields.length > 1}
							onRemove={() => remove(i)}
							register={register}
							watch={watch}
							setValue={setValue}
							errs={errs}
						/>
					))}
				</div>
			) : null}

			{step === 2 ? <ReviewStep watch={watch} /> : null}

			{step === 2 ? (
				<>
					{/* Missing required data is unreachable from Review: those fields
					    live on earlier steps, so handleSubmit would just fail
					    silently. Say what's wrong and offer the jump. */}
					{incompleteStep !== null ? (
						<Galat
							className="flex-wrap items-center gap-3 p-4 text-sm"
							judul={
								<>
									Masih ada data wajib yang belum lengkap di langkah{" "}
									<strong>{STEPS[incompleteStep]}</strong>. Lengkapi dulu
									sebelum mengirim.
								</>
							}
							aksi={
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setStep(incompleteStep)}
								>
									Perbaiki sekarang
								</Button>
							}
						/>
					) : null}
					<div className="flex items-start gap-2">
						<Checkbox
							id="consent"
							checked={watch("consent_pdp")}
							onCheckedChange={(c) =>
								setValue("consent_pdp", (c === true) as true, {
									shouldValidate: true,
								})
							}
						/>
						<Label
							htmlFor="consent"
							className="font-normal text-sm leading-snug"
						>
							Saya menyetujui data pribadi keluarga ini disimpan dan dikelola
							oleh pengurus RT sesuai UU No. 27/2022.
						</Label>
					</div>
					{errs.consent_pdp?.message ? (
						<p className="text-destructive text-sm">
							{errs.consent_pdp.message}
						</p>
					) : null}
				</>
			) : null}

			<div className="flex justify-between gap-3">
				<Button
					type="button"
					variant="outline"
					disabled={step === 0}
					onClick={() => setStep(Math.max(step - 1, 0))}
				>
					Kembali
				</Button>
				{step < STEPS.length - 1 ? (
					<Button type="button" onClick={next}>
						Lanjut
					</Button>
				) : (
					<Button
						type="submit"
						disabled={
							mutation.isPending || claimPending || incompleteStep !== null
						}
					>
						{mutation.isPending || claimPending ? "Menyimpan…" : "Simpan KK"}
					</Button>
				)}
			</div>
		</form>
	);
}

function Stepper({ step }: { step: number }) {
	return (
		<ol className="flex gap-2 text-sm">
			{STEPS.map((label, i) => (
				<li
					key={label}
					className={`flex items-center gap-2 rounded-md px-3 py-1.5 ${
						i === step
							? "bg-primary text-primary-foreground"
							: i < step
								? "bg-muted text-foreground"
								: "text-muted-foreground"
					}`}
				>
					<span className="font-medium">{i + 1}.</span> {label}
				</li>
			))}
		</ol>
	);
}

type FormApi = ReturnType<typeof useForm<KeluargaCreateForm>>;

/**
 * AnggotaCard — satu kartu per anggota.
 *
 * Tombol hapus membuka konfirmasi dulu: isian anggota itu belasan kolom dan
 * `remove()` dari useFieldArray tidak bisa dibatalkan, jadi satu klik tak
 * sengaja = data hilang. Sama seperti hapus KK dan hapus akun (laporan 12 Sep).
 */
function AnggotaCard({
	index: i,
	canRemove,
	onRemove,
	register,
	watch,
	setValue,
	errs,
}: {
	index: number;
	canRemove: boolean;
	onRemove: () => void;
	register: FormApi["register"];
	watch: FormApi["watch"];
	setValue: FormApi["setValue"];
	errs: FormApi["formState"]["errors"];
}) {
	const [konfirmasiHapus, setKonfirmasiHapus] = useState(false);
	// §6.6 NIK self-validation — warning only, never blocks submit.
	const warning = nikWarning(
		watch(`anggota.${i}.nik`) ?? "",
		watch(`anggota.${i}.tanggal_lahir`) ?? "",
		watch(`anggota.${i}.jenis_kelamin`) ?? "",
	);

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Anggota {i + 1}</CardTitle>
				{/* Hapus anggota: pojok kanan atas, warna merah — dulu ghost abu
				    di tengah baris sehingga terbaca sebagai aksi biasa. */}
				{canRemove ? (
					<CardAction>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={`Hapus anggota ${i + 1}`}
							className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
							onClick={() => setKonfirmasiHapus(true)}
						>
							<Trash2 className="size-4" />
						</Button>
						<AlertDialog
							open={konfirmasiHapus}
							onOpenChange={setKonfirmasiHapus}
						>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Hapus anggota {i + 1}?</AlertDialogTitle>
									<AlertDialogDescription>
										Semua isian anggota ini (NIK, tanggal lahir, pekerjaan, nama
										orang tua, dan lainnya) akan dikosongkan. Tindakan ini tidak
										bisa dibatalkan.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Batal</AlertDialogCancel>
									<AlertDialogAction
										variant="destructive"
										onClick={() => {
											onRemove();
											setKonfirmasiHapus(false);
										}}
									>
										<Trash2 className="size-4" /> Hapus
									</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="grid gap-4 sm:grid-cols-2">
				<Field label="NIK" required error={errs.anggota?.[i]?.nik?.message}>
					<DigitsInput
						placeholder="16 digit angka"
						{...register(`anggota.${i}.nik`)}
					/>
				</Field>
				<Field
					label="Nama Lengkap"
					required
					error={errs.anggota?.[i]?.nama_lengkap?.message}
				>
					<Input
						placeholder="Sesuai KTP"
						{...register(`anggota.${i}.nama_lengkap`)}
						maxLength={MAKS_NAMA}
					/>
				</Field>
				<Field label="Jenis Kelamin" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.jenis_kelamin`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.jenis_kelamin`,
									v as "Laki-laki" | "Perempuan",
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="Laki-laki">Laki-laki</SelectItem>
								<SelectItem value="Perempuan">Perempuan</SelectItem>
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field label="Hubungan dalam Keluarga" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.status_hubungan_dalam_keluarga`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.status_hubungan_dalam_keluarga`,
									v as (typeof HUBUNGAN)[number],
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{HUBUNGAN.map((o) => (
									<SelectItem key={o} value={o}>
										{o}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field
					label="Tempat Lahir"
					required
					error={errs.anggota?.[i]?.tempat_lahir?.message}
				>
					<Input
						placeholder="Contoh: Bandung"
						{...register(`anggota.${i}.tempat_lahir`)}
						maxLength={MAKS_TEMPAT}
					/>
				</Field>
				<Field
					label="Tanggal Lahir"
					required
					error={errs.anggota?.[i]?.tanggal_lahir?.message}
				>
					<TanggalPicker
						value={watch(`anggota.${i}.tanggal_lahir`) ?? ""}
						onChange={(iso) =>
							setValue(`anggota.${i}.tanggal_lahir`, iso, {
								shouldValidate: true,
								shouldDirty: true,
							})
						}
					/>
				</Field>
				<Field label="Agama" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.agama`)}
							onValueChange={(v) =>
								setValue(`anggota.${i}.agama`, v as (typeof AGAMA)[number])
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{AGAMA.map((o) => (
									<SelectItem key={o} value={o}>
										{o}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field label="Status Perkawinan" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.status_perkawinan`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.status_perkawinan`,
									v as (typeof STATUS_KAWIN)[number],
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{STATUS_KAWIN.map((o) => (
									<SelectItem key={o} value={o}>
										{o}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field label="Pendidikan Terakhir" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.pendidikan_terakhir`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.pendidikan_terakhir`,
									v as (typeof PENDIDIKAN)[number],
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{PENDIDIKAN.map((o) => (
									<SelectItem key={o} value={o}>
										{o}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field
					label="Jenis Pekerjaan"
					required
					error={errs.anggota?.[i]?.jenis_pekerjaan?.message}
				>
					<Input
						placeholder="Contoh: Karyawan Swasta"
						{...register(`anggota.${i}.jenis_pekerjaan`)}
						maxLength={MAKS_NAMA}
					/>
				</Field>
				<Field label="Golongan Darah">
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.golongan_darah`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.golongan_darah`,
									v as (typeof GOLONGAN_DARAH)[number],
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{/* Grouped so "O" (golongan saja) can't be mistaken for "O+"
								    (dengan rhesus). Most KK only record the letter, so that
								    group comes first and "Tidak Tahu" sits at the top as the
								    honest default. */}
								<SelectItem value="Tidak Tahu">Tidak tahu</SelectItem>
								<SelectSeparator />
								<SelectGroup>
									<SelectLabel>Tanpa rhesus (seperti di KK)</SelectLabel>
									{GOLONGAN_DARAH_GROUPS.tanpaRhesus.map((o) => (
										<SelectItem key={o} value={o}>
											{o}
										</SelectItem>
									))}
								</SelectGroup>
								<SelectSeparator />
								<SelectGroup>
									<SelectLabel>Dengan rhesus (+/−)</SelectLabel>
									{GOLONGAN_DARAH_GROUPS.denganRhesus.map((o) => (
										<SelectItem key={o} value={o}>
											{o}
										</SelectItem>
									))}
								</SelectGroup>
							</SelectContent>
						</Select>
					)}
				</Field>
				<Field label="Kewarganegaraan" required>
					{(a11y) => (
						<Select
							value={watch(`anggota.${i}.kewarganegaraan`)}
							onValueChange={(v) =>
								setValue(
									`anggota.${i}.kewarganegaraan`,
									v as (typeof KEWARGANEGARAAN)[number],
								)
							}
						>
							<SelectTrigger {...a11y}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{KEWARGANEGARAAN.map((o) => (
									<SelectItem key={o} value={o}>
										{o}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
				{/* WNA-only immigration docs (§6.2) — hidden for WNI. */}
				{watch(`anggota.${i}.kewarganegaraan`) === "WNA" ? (
					<>
						<Field
							label="No. Paspor"
							error={errs.anggota?.[i]?.no_paspor?.message}
						>
							<Input
								placeholder="Nomor paspor"
								{...register(`anggota.${i}.no_paspor`)}
								maxLength={MAKS_NO_DOKUMEN}
							/>
						</Field>
						<Field label="No. KITAS / KITAP">
							<Input
								placeholder="Nomor KITAS/KITAP"
								{...register(`anggota.${i}.no_kitas_kitap`)}
								maxLength={MAKS_NO_DOKUMEN}
							/>
						</Field>
					</>
				) : null}
				<Field
					label="Nama Ayah"
					required
					error={errs.anggota?.[i]?.nama_ayah?.message}
				>
					<Input
						placeholder="Nama ayah"
						{...register(`anggota.${i}.nama_ayah`)}
						maxLength={MAKS_NAMA}
					/>
				</Field>
				<Field
					label="Nama Ibu"
					required
					error={errs.anggota?.[i]?.nama_ibu?.message}
				>
					<Input
						placeholder="Nama ibu"
						{...register(`anggota.${i}.nama_ibu`)}
						maxLength={MAKS_NAMA}
					/>
				</Field>
				<Field label="No. Telepon">
					<HpInput
						placeholder="08xxxxxxxxxx"
						{...register(`anggota.${i}.no_telepon`)}
					/>
				</Field>

				{warning ? (
					<Peringatan className="p-2 sm:col-span-2">
						<span>{warning}</span>
					</Peringatan>
				) : null}
			</CardContent>
		</Card>
	);
}

function ReviewStep({ watch }: { watch: FormApi["watch"] }) {
	const kk = watch();
	return (
		<Card>
			<CardHeader>
				<CardTitle>Review</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4 text-sm">
				<div className="grid gap-2 sm:grid-cols-2">
					<Row label="No. KK" value={kk.no_kk} />
					<Row label="Telepon" value={kk.no_telepon_kk} />
					<Row label="Alamat" value={kk.alamat} />
					<Row label="Blok / Gang" value={kk.blok_gang} />
					<Row label="Kepemilikan" value={kk.status_kepemilikan_rumah} />
					<Row label="Email" value={kk.email_kk} />
				</div>
				<div className="border-t pt-3">
					<p className="mb-2 font-medium">
						Anggota ({kk.anggota?.length ?? 0})
					</p>
					<ul className="space-y-1">
						{kk.anggota?.map((a, i) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: read-only review list, never reordered
								key={`${a.nik || "x"}-${a.nama_lengkap || "y"}-${i}`}
								className="text-muted-foreground"
							>
								{a.nama_lengkap || "(tanpa nama)"} · {a.nik || "(tanpa NIK)"} ·{" "}
								{a.status_hubungan_dalam_keluarga}
							</li>
						))}
					</ul>
				</div>
			</CardContent>
		</Card>
	);
}

function Row({ label, value }: { label: string; value?: string }) {
	return (
		<div>
			<span className="text-muted-foreground">{label}: </span>
			<span>{value || "—"}</span>
		</div>
	);
}
