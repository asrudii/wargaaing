"use client";

import { FileUp, HardDrive } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DokumenCard } from "@/components/dokumen/dokumen-card";
import { DokumenUnggahDialog } from "@/components/dokumen/dokumen-unggah-dialog";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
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
import { Card, CardContent } from "@/components/ui/card";
import { ApiError } from "@/lib/api/client";
import {
	type DokumenRow,
	useDokumenList,
	useDokumenNonaktifkan,
} from "@/lib/queries/dokumen";
import { ukuranBerkas } from "@/lib/utils";

/**
 * Halaman kelola dokumen pengurus (F4 di doc dokumen).
 *
 * Isinya cuma integrasi ke route yang sudah ada: daftar (GET), unggah (POST),
 * nonaktifkan (DELETE). Tidak ada validasi tipe/ukuran di sini — server yang
 * memutuskan, dan pesannya ditampilkan apa adanya supaya pengurus melihat
 * alasan sebenarnya ("hanya PDF, JPG, atau PNG", bukan "berkas tidak valid").
 *
 * Nonaktifkan = SOFT DELETE: objeknya sengaja tidak dihapus dari penyimpanan
 * (keputusan 5) supaya salah hapus masih bisa dipulihkan. Teks konfirmasinya
 * menyebut itu, jangan diganti jadi "hapus permanen" — itu janji yang tidak
 * ditepati kode.
 */
export function DokumenDirectory() {
	const { data, isLoading, isError, error, refetch } = useDokumenList();
	const nonaktif = useDokumenNonaktifkan();
	const [unggahOpen, setUnggahOpen] = useState(false);
	const [target, setTarget] = useState<DokumenRow | null>(null);

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return (
			<Galat
				judul="Gagal memuat daftar dokumen."
				pesan={error instanceof Error ? error.message : undefined}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const rows = data?.dokumen ?? [];
	const kuota = data?.kuota ?? { jumlah: 0, bytes: 0, maksJumlah: 0 };
	// Kuota dihitung server atas SELURUH kumpulan dokumen shared — bukan per
	// RT lagi (keputusan Udi 2026-09-28). Dulu tombol Unggah dimatikan hanya
	// di sebagian mode supaya unggahan RT yang belum penuh tidak ikut
	// terblokir; sekarang tidak ada RT yang perlu dikecualikan, jadi
	// pemeriksaannya seragam.
	const penuh = kuota.maksJumlah > 0 && kuota.jumlah >= kuota.maksJumlah;

	async function jalankanNonaktif() {
		if (!target) return;
		try {
			await nonaktif.mutateAsync(target.idDokumen);
			toast.success("Dokumen dinonaktifkan");
			setTarget(null);
		} catch (e) {
			toast.error(
				e instanceof ApiError ? e.message : "Gagal menonaktifkan dokumen",
			);
		}
	}

	return (
		<div className="space-y-4">
			<Card>
				<CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
					<div className="space-y-1">
						<div className="flex items-center gap-2 text-muted-foreground text-sm">
							<HardDrive className="size-4" />
							Dokumen tersimpan
						</div>
						<p className="font-semibold text-2xl tabular-nums">
							{kuota.jumlah}
							{kuota.maksJumlah > 0 ? (
								<span className="font-normal text-muted-foreground text-sm">
									{" "}
									/ {kuota.maksJumlah}
								</span>
							) : null}
						</p>
						<p className="text-muted-foreground text-xs">
							Terpakai {ukuranBerkas(kuota.bytes)} dari kuota penyimpanan.
						</p>
					</div>
					<Button
						onClick={() => setUnggahOpen(true)}
						disabled={penuh}
						className="h-10 gap-1.5"
					>
						<FileUp className="size-4" /> Unggah
					</Button>
				</CardContent>
			</Card>

			{penuh ? (
				<Galat
					judul="Kuota dokumen penuh."
					pesan={`Batas ${kuota.maksJumlah} dokumen sudah tercapai. Nonaktifkan dokumen lama dulu sebelum mengunggah yang baru.`}
					ikon="berkas"
				/>
			) : null}

			{rows.length === 0 ? (
				<Kosong
					ikon="berkas"
					judul="Belum ada dokumen."
					petunjuk="Unggah formulir, pengumuman, atau surat supaya warga bisa mengunduhnya sendiri."
					aksi={
						<Button onClick={() => setUnggahOpen(true)} className="gap-1.5">
							<FileUp className="size-4" /> Unggah dokumen
						</Button>
					}
				/>
			) : (
				<div className="space-y-3">
					{rows.map((d) => (
						<DokumenCard key={d.idDokumen} d={d} onNonaktifkan={setTarget} />
					))}
				</div>
			)}

			<DokumenUnggahDialog open={unggahOpen} onOpenChange={setUnggahOpen} />

			<AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Nonaktifkan dokumen ini?</AlertDialogTitle>
						<AlertDialogDescription>
							<strong>{target?.judul}</strong> tidak lagi muncul di daftar
							dokumen dan tidak bisa diunduh warga. Berkasnya tetap tersimpan di
							penyimpanan, jadi masih bisa dipulihkan lewat spreadsheet. Lanjut?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={nonaktif.isPending}>
							Batal
						</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={nonaktif.isPending}
							onClick={(e) => {
								e.preventDefault();
								void jalankanNonaktif();
							}}
						>
							{nonaktif.isPending ? "Menonaktifkan…" : "Ya, nonaktifkan"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
