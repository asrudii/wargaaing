"use client";

import { Eye, MoreVertical, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { VerifikasiCard } from "@/components/keluarga/verifikasi-card";
import { DetailSkeleton } from "@/components/shared/loading-skeletons";
import { MobileList, MobileListCard } from "@/components/shared/mobile-list";
import { NikMasked } from "@/components/shared/nik-masked";
import { Galat, Kosong, Peringatan } from "@/components/shared/state";
import { StatusBadge } from "@/components/shared/status-badge";
import { TombolKembali } from "@/components/shared/tombol-kembali";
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
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { ApiError } from "@/lib/api/client";
import { useDeleteKeluarga, useKeluargaDetail } from "@/lib/queries/keluarga";
import { useWargaList } from "@/lib/queries/warga";
import { STATUS } from "@/lib/services/status";

/** Aksi per anggota keluarga — dropdown sama seperti di direktori warga.
    Link membawa ?dari biar tombol Kembali & lanjut Edit tetap ke KK asal. */
function AnggotaRowMenu({ id, kkId }: { id: string; kkId: string }) {
	const dari = encodeURIComponent(`/keluarga/${kkId}`);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size="icon"
					variant="ghost"
					aria-label="Aksi"
					className="size-8"
				>
					<MoreVertical className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<Link href={`/warga/${id}?dari=/keluarga/${kkId}`}>
						<Eye /> Detail
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={`/warga/${id}/edit?dari=${dari}`}>
						<Pencil /> Edit
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function Row({ label, value }: { label: string; value?: string }) {
	return (
		<div className="grid grid-cols-3 gap-2 border-b py-2 text-sm">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="col-span-2">{value || "—"}</dd>
		</div>
	);
}

/** KK detail: header info + member table + edit/delete (pengurus). */
export function KeluargaDetail({
	id,
	canManage,
}: {
	id: string;
	canManage: boolean;
}) {
	const router = useRouter();
	const { data: kk, isLoading, error } = useKeluargaDetail(id);
	const { data: allWarga } = useWargaList();
	const del = useDeleteKeluarga();
	const [confirmOpen, setConfirmOpen] = useState(false);

	if (isLoading) return <DetailSkeleton rows={6} />;
	if (error || !kk)
		return (
			<div className="space-y-4">
				<TombolKembali href="/keluarga" label="Kembali ke daftar KK" />
				<p className="text-muted-foreground text-sm">KK tidak ditemukan.</p>
			</div>
		);

	const anggota = (allWarga ?? [])
		.filter((w) => w.id_keluarga === id)
		.sort((a) =>
			a.status_hubungan_dalam_keluarga === "Kepala Keluarga" ? -1 : 1,
		);

	const version = kk.diperbarui_pada;

	function onDelete() {
		del.mutate(
			{ id, version: version || "*" },
			{
				onSuccess: () => {
					toast.success("KK diarsipkan.");
					setConfirmOpen(false);
					// replace, bukan push: tombol back browser tidak boleh
					// balik ke detail KK yang sudah diarsip ("KK tidak
					// ditemukan"). Edit warga balik ke asal; hapus dari
					// detail KK tidak punya asal — daftar adalah rumahnya.
					router.replace("/keluarga");
				},
				onError: (e) => {
					if (e instanceof ApiError && e.code === "CONFLICT") {
						toast.error("Data baru saja diubah orang lain. Muat ulang dulu.");
					} else {
						toast.error("Gagal menghapus. Coba lagi.");
					}
				},
			},
		);
	}

	return (
		// Isinya baris label/nilai pendek. Selebar layar, label dan nilainya
		// terpisah ratusan piksel; kolomnya dibatasi supaya tepi baris, tombol,
		// dan tabel anggota rata satu garis.
		<div className="max-w-3xl space-y-6">
			<TombolKembali href="/keluarga" label="Kembali ke daftar KK" />
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<div className="flex items-center gap-2">
						<h1 className="font-semibold text-2xl">
							{kk.nama_kepala_keluarga}
						</h1>
						<StatusBadge status={kk.status_verifikasi} />
					</div>
					<p className="text-muted-foreground text-sm">KK {kk.no_kk}</p>
				</div>
				{canManage ? (
					<div className="flex gap-2">
						<Button asChild size="sm" variant="outline">
							<Link href={`/keluarga/${id}/edit`}>
								<Pencil className="size-4" /> Edit
							</Link>
						</Button>
						<Button
							size="sm"
							variant="destructive"
							onClick={() => setConfirmOpen(true)}
						>
							<Trash2 className="size-4" /> Hapus
						</Button>
					</div>
				) : null}
			</div>

			{canManage && kk.status_verifikasi === STATUS.MENUNGGU ? (
				<Peringatan className="p-4">
					<p className="mb-3 font-medium text-sm">
						KK ini menunggu verifikasi. Tinjau data di bawah, lalu:
					</p>
					<VerifikasiCard kk={kk} headerless onDone={() => router.refresh()} />
				</Peringatan>
			) : null}

			{kk.status_verifikasi === STATUS.PERBAIKAN && kk.catatan_verifikasi ? (
				<Galat
					ikon={null}
					className="p-4"
					judul="Catatan perbaikan dari pengurus:"
					pesan={kk.catatan_verifikasi}
				/>
			) : null}

			<dl>
				<Row label="Alamat" value={kk.alamat} />
				<Row label="Blok / Gang" value={kk.blok_gang} />
				<Row label="RT / RW" value={`${kk.rt} / ${kk.rw}`} />
				<Row label="Kelurahan/Desa" value={kk.kelurahan_desa} />
				<Row label="Kecamatan" value={kk.kecamatan} />
				<Row label="Kabupaten/Kota" value={kk.kabupaten_kota} />
				<Row label="Provinsi" value={kk.provinsi} />
				<Row label="Kepemilikan Rumah" value={kk.status_kepemilikan_rumah} />
				<Row label="No. Telepon" value={kk.no_telepon_kk} />
				<Row label="Email" value={kk.email_kk} />
			</dl>

			<div>
				<h2 className="mb-2 font-medium text-sm">
					Anggota Keluarga ({anggota.length})
				</h2>
				{anggota.length === 0 ? (
					<Kosong ikon="warga" judul="Belum ada anggota." />
				) : (
					<>
						{/* Phones: tappable member cards instead of a cramped table. */}
						<MobileList>
							{anggota.map((w) => (
								<MobileListCard
									key={w.id_warga}
									href={`/warga/${w.id_warga}?dari=/keluarga/${id}`}
									title={w.nama_lengkap}
									subtitle={w.status_hubungan_dalam_keluarga}
									meta={
										<span className="text-muted-foreground text-xs tabular-nums">
											NIK <NikMasked nik={w.nik} />
										</span>
									}
									trailing={<AnggotaRowMenu id={w.id_warga} kkId={id} />}
								/>
							))}
						</MobileList>

						<Table className="hidden md:table">
							<TableHeader>
								<TableRow>
									<TableHead>Nama</TableHead>
									<TableHead className="hidden sm:table-cell">NIK</TableHead>
									<TableHead className="hidden sm:table-cell">
										Hubungan
									</TableHead>
									<TableHead />
								</TableRow>
							</TableHeader>
							<TableBody>
								{anggota.map((w) => (
									<TableRow key={w.id_warga}>
										<TableCell className="font-medium">
											{w.nama_lengkap}
											<span className="mt-0.5 block text-muted-foreground text-xs sm:hidden">
												{w.status_hubungan_dalam_keluarga}
											</span>
										</TableCell>
										<TableCell className="hidden sm:table-cell">
											<NikMasked nik={w.nik} />
										</TableCell>
										<TableCell className="hidden sm:table-cell">
											{w.status_hubungan_dalam_keluarga}
										</TableCell>
										<TableCell className="text-right">
											<AnggotaRowMenu id={w.id_warga} kkId={id} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</>
				)}
			</div>

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Hapus KK ini?</AlertDialogTitle>
						<AlertDialogDescription>
							KK <strong>{kk.no_kk}</strong> ({kk.nama_kepala_keluarga}) dan{" "}
							{anggota.length} anggotanya akan diarsipkan (tidak aktif). Data
							tetap tersimpan dan bisa dipulihkan lewat spreadsheet. Lanjut?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={del.isPending}>
							Batal
						</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={del.isPending}
							onClick={(e) => {
								e.preventDefault();
								onDelete();
							}}
						>
							{del.isPending ? "Menghapus…" : "Ya, hapus"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
