"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DonasiCard } from "@/components/donasi/donasi-card";
import { DonasiFormDialog } from "@/components/donasi/donasi-form-dialog";
import { KontribusiPanel } from "@/components/donasi/kontribusi-panel";
import { Galat, Memuat } from "@/components/shared/state";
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
import { useDonasiDetail, useDonasiUbah } from "@/lib/queries/donasi";

/**
 * Detail kegiatan untuk PENGURUS: ubah, buka/tutup, dan verifikasi donasi masuk
 * (§6.1, §6.5).
 *
 * DIUBAH Udi 2026-09-30: "tutup donasi tidak ada konfirmasi dulu, tidak ada
 * loading juga". Menutup donasi MENGhentikan warga berdonasi, jadi:
 *
 *  - tombolnya membuka konfirmasi dulu, tidak langsung jalan;
 *  - tombolnya mati (`isPending`) selama permintaan berjalan — tanpa itu user
 *    mengklik 2–3× dan klik kedua gagal 409 (optimistic lock) seolah-olah
 *    sistemnya rusak.
 */
export function DonasiDetail({
	id,
	emailSaya,
}: {
	id: string;
	emailSaya: string;
}) {
	const { data, isLoading, isError, error, refetch } = useDonasiDetail(id);
	const ubah = useDonasiUbah();
	const [formOpen, setFormOpen] = useState(false);
	const [konfirmasiStatus, setKonfirmasiStatus] = useState(false);

	if (isLoading) {
		return <Memuat label="Memuat donasi…" />;
	}
	if (isError || !data) {
		return (
			<div className="space-y-3">
				<Galat
					judul={(error as Error)?.message ?? "Donasi tidak ditemukan."}
					onCobaLagi={() => refetch()}
				/>
				<TombolKembali href="/donasi" label="Semua donasi" />
			</div>
		);
	}

	const r = data.row;
	const dibuka = r.status === "DIBUKA";
	const menunggu = data.kontribusi.filter(
		(k) => k.status === "MENUNGGU",
	).length;

	async function toggleStatus() {
		const mauDitutup = dibuka;
		try {
			await ubah.mutateAsync({
				id,
				status: mauDitutup ? "DITUTUP" : "DIBUKA",
				diperbarui_pada: r.diperbarui_pada,
			});
			toast.success(mauDitutup ? "Donasi ditutup." : "Donasi dibuka lagi.");
			setKonfirmasiStatus(false);
		} catch (e) {
			const pesan =
				(e as { response?: { data?: { error?: { message?: string } } } })
					?.response?.data?.error?.message ??
				"Gagal mengubah status. Coba lagi.";
			toast.error(pesan);
		}
	}

	return (
		<div className="space-y-5">
			<div className="flex items-center justify-between gap-2">
				<TombolKembali href="/donasi" label="Semua donasi" />
				<div className="flex gap-2">
					<Button variant="outline" size="sm" onClick={() => setFormOpen(true)}>
						Ubah
					</Button>
					<Button
						size="sm"
						variant={dibuka ? "outline" : "default"}
						disabled={ubah.isPending}
						onClick={() => setKonfirmasiStatus(true)}
					>
						{ubah.isPending ? (
							<Loader2 className="size-4 animate-spin" />
						) : null}
						{ubah.isPending
							? dibuka
								? "Menutup…"
								: "Membuka…"
							: dibuka
								? "Tutup donasi"
								: "Buka lagi"}
					</Button>
				</div>
			</div>

			<DonasiCard item={data} />

			{menunggu > 0 ? (
				<p className="text-sm">
					<span className="font-medium">
						{menunggu} donasi menunggu verifikasi
					</span>{" "}
					— progres di atas baru menghitung yang sudah kamu verifikasi.
				</p>
			) : null}

			<KontribusiPanel kontribusi={data.kontribusi} emailSaya={emailSaya} />

			<DonasiFormDialog
				open={formOpen}
				donasi={r}
				onOpenChange={(v) => {
					setFormOpen(v);
					if (!v) refetch();
				}}
			/>

			{/* Konfirmasi tutup/buka. Hanya yang MENUTUP yang dikonfirmasi —
			    membuka lagi sifatnya memulihkan dan dampaknya ringan, jadi
			    langsung jalan supaya user tidak capek klik dua kali. */}
			<AlertDialog open={konfirmasiStatus} onOpenChange={setKonfirmasiStatus}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{dibuka
								? `Tutup donasi "${r.judul}"?`
								: `Buka lagi "${r.judul}"?`}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{dibuka
								? "Warga tidak bisa lagi berdonasi ke kegiatan ini. Progres dan riwayat donasi yang sudah masuk tetap tersimpan, dan kamu bisa membukanya lagi kapan saja."
								: "Warga bisa berdonasi lagi ke kegiatan ini."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Batal</AlertDialogCancel>
						<AlertDialogAction
							variant={dibuka ? "destructive" : "default"}
							disabled={ubah.isPending}
							onClick={(e) => {
								// Jangan biarkan dialog menutup sendiri sebelum server
								// menjawab — kalau gagal, user harus melihat sebabnya.
								e.preventDefault();
								void toggleStatus();
							}}
						>
							{ubah.isPending ? (
								<Loader2 className="size-4 animate-spin" />
							) : null}
							{ubah.isPending
								? "Menyimpan…"
								: dibuka
									? "Ya, tutup donasi"
									: "Ya, buka lagi"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
