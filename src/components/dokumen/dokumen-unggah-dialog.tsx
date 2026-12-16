"use client";

import { FileUp, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GalatForm, Peringatan } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { useDokumenUnggah } from "@/lib/queries/dokumen";
import {
	KATEGORI_DOKUMEN,
	type KategoriDokumen,
	MAKS_DESKRIPSI_DOKUMEN,
	MAKS_JUDUL_DOKUMEN,
	MAKS_UKURAN_BERKAS,
	type VisibilitasDokumen,
} from "@/lib/schemas/dokumen";
import { cn, ukuranBerkas } from "@/lib/utils";

/** Diturunkan dari konstanta server supaya angka di layar tak pernah berbeda. */
const MAKS_MB = Math.round(MAKS_UKURAN_BERKAS / 1024 / 1024);

const LABEL_KATEGORI: Record<KategoriDokumen, string> = {
	formulir: "Formulir",
	pengumuman: "Pengumuman",
	surat: "Surat",
	lainnya: "Lainnya",
};

/**
 * Form unggah dokumen pengurus (F4).
 *
 * Unggah cukup PILIH BERKAS dari HP — tanpa kamera langsung (keputusan 3 di
 * doc dokumen). Karena itu tidak ada `capture` di input berkas; `accept` cuma
 * mempersempit pemilih, BUKAN validasi: tipe sebenarnya ditentukan server dari
 * magic bytes (§7 aturan 1), jadi berkas yang dinamai `.pdf` tapi isinya lain
 * tetap ditolak dengan 415.
 *
 * Validasi tidak digandakan di klien. Ukuran, tipe, dan panjang teks diperiksa
 * server; di sini hanya ditampilkan pesannya. Menyalin aturan ke klien
 * menghasilkan dua pesan berbeda untuk satu kesalahan yang sama.
 */
export function DokumenUnggahDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (v: boolean) => void;
}) {
	const unggah = useDokumenUnggah();
	const [berkas, setBerkas] = useState<File | null>(null);
	const [judul, setJudul] = useState("");
	const [deskripsi, setDeskripsi] = useState("");
	const [kategori, setKategori] = useState<KategoriDokumen>("formulir");
	const [visibilitas, setVisibilitas] = useState<VisibilitasDokumen>("warga");
	const [persen, setPersen] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [seret, setSeret] = useState(false);

	// Reset tiap kali dibuka: draft unggahan sebelumnya bukan data yang ingin
	// dikirim ulang (berkas lama + judul lama = dokumen salah judul).
	useEffect(() => {
		if (!open) return;
		setBerkas(null);
		setJudul("");
		setDeskripsi("");
		setKategori("formulir");
		setVisibilitas("warga");
		setPersen(null);
		setError(null);
		setSeret(false);
	}, [open]);

	const sedang = unggah.isPending;

	async function kirim() {
		setError(null);
		if (!berkas) {
			setError("Pilih berkas dulu.");
			return;
		}
		setPersen(0);
		try {
			await unggah.mutateAsync({
				berkas,
				judul: judul.trim(),
				deskripsi: deskripsi.trim(),
				kategori,
				visibilitas,
				onProgress: setPersen,
			});
			toast.success("Dokumen tersimpan");
			onOpenChange(false);
		} catch (e) {
			// Pesan server sudah manusiawi dan spesifik (415 tipe dari isi, 413
			// ukuran, 429 terlalu sering) — tampilkan apa adanya. Tidak ada lagi
			// 422 "Pilih RT spesifik": sejak dokumen jadi SHARED lintas RT
			// (keputusan Udi 2026-09-28) tidak ada RT yang perlu dipilih, jadi
			// dropdown RT sudah dibuang dari dialog ini.
			//
			// `ApiError` SELALU punya pesan (interceptor mengisinya, termasuk
			// untuk kegagalan tanpa badan JSON), jadi tak ada cabang fallback di
			// sini — cabang itu dulu mati dan menyisakan token mentah "NETWORK".
			setError(
				e instanceof ApiError
					? e.message
					: "Gagal mengunggah. Periksa koneksi lalu coba lagi.",
			);
		} finally {
			setPersen(null);
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Unggah dokumen</DialogTitle>
					<DialogDescription>
						Berkas disimpan di penyimpanan dokumen bersama — seluruh pengurus
						bisa mengelola berkas yang sama. Warga hanya melihat dokumen yang
						kamu tandai bisa diunduh warga.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor="dok-berkas">Berkas</Label>
						{/* Area jatuh membungkus input berkas, tidak menggantikannya:
						    seret-dan-lepas cuma ada di desktop, sementara pengurus
						    mengunggah dari HP (keputusan 3 doc dokumen). Klik di mana pun
						    membuka pemilih berkas yang sama. */}
						<button
							type="button"
							onClick={() => document.getElementById("dok-berkas")?.click()}
							onDragOver={(e) => {
								e.preventDefault();
								if (!sedang) setSeret(true);
							}}
							onDragLeave={() => setSeret(false)}
							onDrop={(e) => {
								e.preventDefault();
								setSeret(false);
								if (sedang) return;
								const jatuh = e.dataTransfer.files?.[0];
								// Satu berkas per unggahan: judul/kategori di bawah milik
								// berkas ini, jadi sisanya diabaikan diam-diam.
								if (jatuh) setBerkas(jatuh);
							}}
							disabled={sedang}
							className={cn(
								"flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-5 text-center transition-colors",
								seret
									? "border-primary bg-primary/5"
									: "border-border hover:bg-accent/40",
								sedang && "opacity-60",
							)}
						>
							<FileUp className="size-5 text-muted-foreground" />
							<span className="font-medium text-sm">
								{berkas ? berkas.name : "Seret berkas ke sini"}
							</span>
							<span className="text-muted-foreground text-xs">
								{berkas
									? ukuranBerkas(berkas.size)
									: `atau klik untuk pilih dari perangkat · PDF, JPG, atau PNG, maksimal ${MAKS_MB} MB`}
							</span>
						</button>
						<Input
							id="dok-berkas"
							type="file"
							accept="application/pdf,image/jpeg,image/png"
							disabled={sedang}
							className="sr-only"
							onChange={(e) => setBerkas(e.target.files?.[0] ?? null)}
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="dok-judul">Judul</Label>
						<Input
							id="dok-judul"
							value={judul}
							onChange={(e) => setJudul(e.target.value)}
							placeholder="Formulir Surat Keterangan Domisili"
							maxLength={MAKS_JUDUL_DOKUMEN}
							disabled={sedang}
						/>
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="dok-kategori">Kategori</Label>
							<Select
								value={kategori}
								onValueChange={(v) => setKategori(v as KategoriDokumen)}
								disabled={sedang}
							>
								<SelectTrigger id="dok-kategori" className="h-11 w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent position="popper">
									{KATEGORI_DOKUMEN.map((k) => (
										<SelectItem key={k} value={k}>
											{LABEL_KATEGORI[k]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="dok-visibilitas">Siapa yang boleh unduh</Label>
							<Select
								value={visibilitas}
								onValueChange={(v) => setVisibilitas(v as VisibilitasDokumen)}
								disabled={sedang}
							>
								<SelectTrigger id="dok-visibilitas" className="h-11 w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent position="popper">
									{/* Label HARUS membedakan "tanpa akun" dari "perlu akun".
									    Sebelumnya `warga` berlabel "Warga (termasuk tanpa
									    akun)" padahal tetap butuh akun — itu yang membuat
									    Udi mengira sudah mengunggah sebagai publik
									    (2026-09-28) lalu bingung berkasnya tak muncul.
									    Pilihan `publik` yang asli baru ada sekarang. */}
									<SelectItem value="publik">
										Publik (siapa saja, tanpa akun)
									</SelectItem>
									<SelectItem value="warga">
										Warga yang sudah masuk
									</SelectItem>
									<SelectItem value="pengurus">Pengurus saja</SelectItem>
								</SelectContent>
							</Select>
							{/* Pakai <Peringatan>, BUKAN <p> berisi teks penjelas: proyek
							    punya aturan bahwa blok keadaan ditulis dengan komponen
							    dari shared/state (dijaga standar-state.test.ts). */}
							<div className="pt-1">
								<Peringatan>
									{visibilitas === "publik"
										? "Bisa diunduh siapa saja lewat halaman Dokumen Publik — tanpa akun."
										: visibilitas === "warga"
											? "Hanya warga yang sudah masuk."
											: "Hanya pengurus."}
								</Peringatan>
							</div>
						</div>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="dok-deskripsi">Keterangan (opsional)</Label>
						<Textarea
							id="dok-deskripsi"
							value={deskripsi}
							onChange={(e) => setDeskripsi(e.target.value)}
							placeholder="Untuk keperluan apa dokumen ini"
							maxLength={MAKS_DESKRIPSI_DOKUMEN}
							rows={3}
							disabled={sedang}
						/>
					</div>

					{sedang ? (
						<p className="text-muted-foreground text-xs tabular-nums">
							{persen === null ? "Mengunggah…" : `Mengunggah… ${persen}%`}
						</p>
					) : null}

					<GalatForm pesan={error} />
				</div>

				<DialogFooter>
					<Button
						variant="ghost"
						onClick={() => onOpenChange(false)}
						disabled={sedang}
					>
						Batal
					</Button>
					<Button onClick={kirim} disabled={sedang || !berkas}>
						{sedang ? (
							<Loader2 className="size-4 animate-spin" />
						) : (
							<FileUp className="size-4" />
						)}
						Unggah
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
