"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Kosong, Memuat } from "@/components/shared/state";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type RtRow = {
	id_rt: string;
	nama_rt: string;
	rw: string;
	kelurahan: string;
	spreadsheet_id: string;
	is_aktif: boolean;
};

type FormState = {
	mode: "tambah" | "edit";
	id_rt: string;
	nama_rt: string;
	rw: string;
	kelurahan: string;
	spreadsheet_id: string;
};

const EMPTY: FormState = {
	mode: "tambah",
	id_rt: "",
	nama_rt: "",
	rw: "",
	kelurahan: "",
	spreadsheet_id: "",
};

/**
 * GET mengembalikan array baris; mutasi mengembalikan `{ row, daftar }` dengan
 * `daftar` = registry SEGAR (lihat `listRtAdminFresh`) supaya pemanggil bisa
 * mengisi cache tanpa refetch.
 */
type HasilRt = { row?: RtRow; daftar?: RtRow[] };

async function apiRt<T = RtRow[]>(
	url: string,
	method: string,
	body?: unknown,
): Promise<T> {
	const res = await fetch(url, {
		method,
		headers: body ? { "Content-Type": "application/json" } : undefined,
		body: body ? JSON.stringify(body) : undefined,
	});
	const j = await res.json().catch(() => null);
	if (!res.ok) throw new Error(j?.error?.message ?? "Gagal. Coba lagi.");
	return j.data as T;
}

/** Superadmin: daftar + tambah + edit + aktif/nonaktif RT (tab `rt` registry). */
export function RtManager({ lihatSaja = false }: { lihatSaja?: boolean } = {}) {
	const qc = useQueryClient();
	const { data, isLoading } = useQuery<RtRow[]>({
		queryKey: ["rt-admin"],
		queryFn: () => apiRt("/api/v1/rt", "GET"),
	});

	const [form, setForm] = useState<FormState | null>(null);
	const [target, setTarget] = useState<RtRow | null>(null);

	const simpan = useMutation({
		mutationFn: (f: FormState) =>
			f.mode === "tambah"
				? apiRt<HasilRt>("/api/v1/rt", "POST", f)
				: apiRt<HasilRt>(`/api/v1/rt/${encodeURIComponent(f.id_rt)}`, "PATCH", {
						nama_rt: f.nama_rt,
						rw: f.rw,
						kelurahan: f.kelurahan,
					}),
		onSuccess: (hasil, f) => {
			// Respons mutasi membawa daftar SEGAR: tulis langsung ke cache supaya
			// RT yang baru ditambah/diedit langsung tampil tanpa refetch — refetch
			// bisa mendarat di instance serverless lain yang cache-nya masih basi.
			if (Array.isArray(hasil?.daftar)) {
				qc.setQueryData(["rt-admin"], hasil.daftar);
			}
			qc.invalidateQueries({ queryKey: ["rt-admin"] });
			// Dropdown RT di header baca /tenant/selected — segarkan juga.
			qc.invalidateQueries({ queryKey: ["publik", "rt"] });
			toast.success(
				f.mode === "tambah"
					? `RT ${f.id_rt} terdaftar. Set akun pengurusnya di halaman Akun.`
					: "Perubahan RT tersimpan.",
			);
			setForm(null);
		},
		onError: (e) => toast.error(e.message),
	});

	const toggle = useMutation({
		mutationFn: (r: RtRow) =>
			apiRt<HasilRt>(`/api/v1/rt/${encodeURIComponent(r.id_rt)}`, "PATCH", {
				is_aktif: !r.is_aktif,
			}),
		onSuccess: (hasil, r) => {
			if (Array.isArray(hasil?.daftar)) {
				qc.setQueryData(["rt-admin"], hasil.daftar);
			}
			qc.invalidateQueries({ queryKey: ["rt-admin"] });
			qc.invalidateQueries({ queryKey: ["publik", "rt"] });
			toast.success(
				r.is_aktif
					? `RT ${r.id_rt} dinonaktifkan — hilang dari semua dropdown.`
					: `RT ${r.id_rt} aktif kembali.`,
			);
			setTarget(null);
		},
		onError: (e) => toast.error(e.message),
	});

	if (isLoading) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Manajemen RT</CardTitle>
				</CardHeader>
				<CardContent>
					<Memuat />
				</CardContent>
			</Card>
		);
	}

	const daftar = data ?? [];
	return (
		<Card>
			<CardHeader className="flex flex-row items-start justify-between space-y-0">
				<div className="space-y-1.5">
					<CardTitle>Manajemen RT</CardTitle>
					<CardDescription>
						{lihatSaja
							? "Daftar RT di wilayah RW kamu. Hanya untuk melihat."
							: "Tambah RT baru (butuh spreadsheet kosong yang sudah di-share ke service account), ganti nama, atau nonaktifkan."}
					</CardDescription>
				</div>
				{lihatSaja ? null : (
					<Button className="h-9 gap-1.5" onClick={() => setForm({ ...EMPTY })}>
						<Plus className="size-4" /> Tambah RT
					</Button>
				)}
			</CardHeader>
			<CardContent className="space-y-3">
				{daftar.length === 0 ? (
					<Kosong
						ikon="lokasi"
						judul={
							lihatSaja
								? "Belum ada RT terdaftar di wilayah RW kamu."
								: "Belum ada RT terdaftar."
						}
						petunjuk={
							lihatSaja ? undefined : "Tambah RT pertama di kanan atas."
						}
					/>
				) : null}
				{daftar.map((r) => (
					<div
						key={r.id_rt}
						className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
					>
						<div className="min-w-0 space-y-0.5">
							<div className="flex flex-wrap items-center gap-2">
								<span className="font-medium">{r.nama_rt || r.id_rt}</span>
								<Badge
									variant={r.is_aktif ? "default" : "secondary"}
									className="text-xs"
								>
									{r.is_aktif ? "aktif" : "nonaktif"}
								</Badge>
							</div>
							<p className="text-muted-foreground truncate text-xs">
								ID {r.id_rt}
								{r.rw ? ` · RW ${r.rw}` : ""}
								{r.kelurahan ? ` · ${r.kelurahan}` : ""}
							</p>
						</div>
						<div className="flex shrink-0 gap-2">
							<Button
								variant="outline"
								size="sm"
								className="h-9 gap-1.5"
								onClick={() =>
									setForm({
										mode: "edit",
										id_rt: r.id_rt,
										nama_rt: r.nama_rt,
										rw: r.rw,
										kelurahan: r.kelurahan,
										spreadsheet_id: r.spreadsheet_id,
									})
								}
							>
								<Pencil className="size-3.5" /> Edit
							</Button>
							<Button
								variant="ghost"
								size="sm"
								className="h-9 gap-1.5"
								onClick={() => setTarget(r)}
							>
								<Power className="size-3.5" />
								{r.is_aktif ? "Nonaktifkan" : "Aktifkan"}
							</Button>
						</div>
					</div>
				))}
			</CardContent>

			{/* Dialog tambah/edit — id_rt & spreadsheet_id terkunci saat edit. */}
			<Dialog open={form !== null} onOpenChange={(v) => !v && setForm(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>
							{form?.mode === "tambah"
								? "Tambah RT baru"
								: `Edit RT ${form?.id_rt}`}
						</DialogTitle>
						<DialogDescription>
							{form?.mode === "tambah"
								? "Bikin spreadsheet kosong (sheets.new), share ke service account sebagai Editor, lalu tempel ID-nya di sini."
								: "ID RT dan spreadsheet tidak bisa diubah — keduanya kunci data."}
						</DialogDescription>
					</DialogHeader>
					{form ? (
						<div className="space-y-3">
							<div className="space-y-1.5">
								<Label htmlFor="rt-id">ID RT</Label>
								<Input
									id="rt-id"
									value={form.id_rt}
									placeholder="cth: 03"
									disabled={form.mode === "edit"}
									onChange={(e) =>
										setForm({ ...form, id_rt: e.target.value.toLowerCase() })
									}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="rt-nama">Nama RT</Label>
								<Input
									id="rt-nama"
									value={form.nama_rt}
									placeholder="cth: RT 03 Cikalong"
									onChange={(e) =>
										setForm({ ...form, nama_rt: e.target.value })
									}
								/>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div className="space-y-1.5">
									<Label htmlFor="rt-rw">RW</Label>
									<Input
										id="rt-rw"
										value={form.rw}
										placeholder="cth: 03"
										onChange={(e) => setForm({ ...form, rw: e.target.value })}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="rt-kel">Kelurahan</Label>
									<Input
										id="rt-kel"
										value={form.kelurahan}
										placeholder="cth: Cikalong"
										onChange={(e) =>
											setForm({ ...form, kelurahan: e.target.value })
										}
									/>
								</div>
							</div>
							{form.mode === "tambah" ? (
								<div className="space-y-1.5">
									<Label htmlFor="rt-sheet">Spreadsheet ID</Label>
									<Input
										id="rt-sheet"
										value={form.spreadsheet_id}
										placeholder="ID dari URL /spreadsheets/d/<ID>/edit"
										onChange={(e) =>
											setForm({
												...form,
												spreadsheet_id: e.target.value.trim(),
											})
										}
									/>
								</div>
							) : null}
						</div>
					) : null}
					<DialogFooter>
						<Button variant="outline" onClick={() => setForm(null)}>
							Batal
						</Button>
						<Button
							disabled={
								simpan.isPending ||
								!form?.id_rt ||
								!form?.nama_rt ||
								(form.mode === "tambah" && !form?.spreadsheet_id)
							}
							onClick={() => form && simpan.mutate(form)}
						>
							{simpan.isPending ? "Menyimpan…" : "Simpan"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Konfirmasi aktif/nonaktif. */}
			<AlertDialog
				open={!lihatSaja && target !== null}
				onOpenChange={(v) => !v && setTarget(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{target?.is_aktif
								? `Nonaktifkan ${target?.nama_rt || target?.id_rt}?`
								: `Aktifkan ${target?.nama_rt || target?.id_rt}?`}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{target?.is_aktif
								? "RT akan hilang dari dropdown pengurus dan halaman publik. Datanya tidak hilang — aktifkan lagi kapan saja."
								: "RT kembali tampil di dropdown dan halaman publik."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Batal</AlertDialogCancel>
						<AlertDialogAction onClick={() => target && toggle.mutate(target)}>
							{target?.is_aktif ? "Ya, nonaktifkan" : "Ya, aktifkan"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	);
}
