"use client";

import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Kosong, Memuat, Peringatan } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import {
	type RegistrasiPending,
	usePutusRegistrasi,
	useRegistrasiPending,
} from "@/lib/queries/registrasi";

/**
 * Antrean registrasi warga untuk Ketua RT.
 *
 * Kartu menampilkan data klaim (No. KK, NIK, nama, HP) apa adanya.
 * Approval tidak di-gate oleh pencocokan data — pengurus yang menilai.
 */
export function RegistrasiQueue() {
	const { data, isLoading } = useRegistrasiPending();

	if (isLoading) {
		return <Memuat className="py-10" />;
	}

	if (!data || data.length === 0) {
		return (
			<Kosong
				ikon="pendaftar"
				judul="Tidak ada pendaftar baru"
				petunjuk="Registrasi warga yang menunggu akan muncul di sini."
			/>
		);
	}

	return (
		<ul className="max-w-3xl space-y-3">
			{data.map((r) => (
				<KartuRegistrasi key={r.email} r={r} />
			))}
		</ul>
	);
}

function KartuRegistrasi({ r }: { r: RegistrasiPending }) {
	const putus = usePutusRegistrasi();
	const [tolakMode, setTolakMode] = useState(false);
	const [catatan, setCatatan] = useState("");

	const belumIsi = !r.nik_klaim;

	async function jalankan(keputusan: "aktif" | "ditolak") {
		if (keputusan === "ditolak" && catatan.trim() === "") {
			toast.error("Tulis alasan penolakan dulu.");
			return;
		}
		try {
			await putus.mutateAsync({ email: r.email, keputusan, catatan });
			toast.success(
				keputusan === "aktif"
					? `${r.nama_klaim || r.email} disetujui.`
					: "Registrasi ditolak.",
			);
		} catch (e) {
			toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan.");
		}
	}

	return (
		<li className="rounded-xl border p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="truncate font-medium text-sm">
						{r.nama_klaim || "(nama belum diisi)"}
					</p>
					<p className="truncate text-muted-foreground text-xs">{r.email}</p>
				</div>
			</div>

			{belumIsi ? (
				<Peringatan className="mt-3 text-xs">
					Warga belum mengisi No. KK dan NIK.
				</Peringatan>
			) : (
				<dl className="mt-3 space-y-1 text-xs">
					<div className="flex gap-2">
						<dt className="w-24 shrink-0 text-muted-foreground">No. KK</dt>
						<dd className="font-mono">{r.no_kk_klaim}</dd>
					</div>
					<div className="flex gap-2">
						<dt className="w-24 shrink-0 text-muted-foreground">NIK</dt>
						<dd className="font-mono">{r.nik_klaim}</dd>
					</div>
					<div className="flex gap-2">
						<dt className="w-24 shrink-0 text-muted-foreground">No. HP</dt>
						<dd className="font-mono">{r.no_hp || "—"}</dd>
					</div>
				</dl>
			)}

			{tolakMode ? (
				<div className="mt-3 space-y-2">
					<Input
						value={catatan}
						onChange={(e) => setCatatan(e.target.value)}
						placeholder="Alasan penolakan (wajib)"
						maxLength={300}
					/>
					<div className="flex gap-2">
						<Button
							size="sm"
							variant="destructive"
							disabled={putus.isPending}
							onClick={() => jalankan("ditolak")}
						>
							{putus.isPending ? (
								<Loader2 className="size-4 animate-spin" />
							) : (
								<X className="size-4" />
							)}
							Tolak
						</Button>
						<Button
							size="sm"
							variant="outline"
							onClick={() => setTolakMode(false)}
						>
							Batal
						</Button>
					</div>
				</div>
			) : (
				<div className="mt-3 flex gap-2">
					<Button
						size="sm"
						disabled={putus.isPending}
						onClick={() => jalankan("aktif")}
					>
						{putus.isPending ? (
							<Loader2 className="size-4 animate-spin" />
						) : (
							<Check className="size-4" />
						)}
						Setujui
					</Button>
					<Button
						size="sm"
						variant="outline"
						onClick={() => setTolakMode(true)}
					>
						<X className="size-4" />
						Tolak
					</Button>
				</div>
			)}
		</li>
	);
}
