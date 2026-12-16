"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { GalatForm } from "@/components/shared/state";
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
import { Textarea } from "@/components/ui/textarea";
import type { DonasiRow } from "@/lib/queries/donasi";
import { useDonasiBuat, useDonasiUbah } from "@/lib/queries/donasi";

/**
 * Form buat/ubah kegiatan donasi (§6.1).
 *
 * `diperbarui_pada` yang dilihat klien ikut dikirim saat mengubah, supaya server
 * bisa menolak tulis yang menimpa perubahan pengurus lain (409 → "muat ulang").
 */
export function DonasiFormDialog({
	open,
	onOpenChange,
	donasi,
}: {
	open: boolean;
	onOpenChange: (v: boolean) => void;
	donasi?: DonasiRow | null;
}) {
	const idUbah = donasi?.id_donasi;
	const ubah = useDonasiUbah();
	const buat = useDonasiBuat();
	const [judul, setJudul] = useState("");
	const [deskripsi, setDeskripsi] = useState("");
	const [target, setTarget] = useState("");
	const [tenggat, setTenggat] = useState("");
	const [bank, setBank] = useState("");
	const [nomor, setNomor] = useState("");
	const [kontak, setKontak] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	useEffect(() => {
		if (!open) return;
		setJudul(donasi?.judul ?? "");
		setDeskripsi(donasi?.deskripsi ?? "");
		setTarget(donasi?.target ?? "");
		setTenggat(donasi?.tenggat ?? "");
		setBank(donasi?.bank_tujuan ?? "");
		setNomor(donasi?.nomor_tujuan ?? "");
		setKontak(donasi?.kontak_penanggung_jawab ?? "");
		setError(null);
	}, [open, donasi]);

	async function kirim() {
		setError(null);
		const nominal = Number(target);
		if (!Number.isInteger(nominal) || nominal <= 0) {
			setError("Target harus angka rupiah bulat lebih dari 0.");
			return;
		}
		// Dicegat di sini supaya pengurus melihat sebabnya di formulir, bukan
		// sebagai galat 422 dari server setelah menekan Simpan. Dua field,
		// dua-duanya wajib: bank tanpa nomor (atau sebaliknya) tetap membuat
		// donasi tak bisa diselesaikan warga.
		if (!bank.trim()) {
			setError("Nama bank / e-wallet tujuan wajib diisi.");
			return;
		}
		if (!nomor.trim()) {
			setError("Nomor rekening / e-wallet tujuan wajib diisi.");
			return;
		}
		setPending(true);
		try {
			if (idUbah) {
				await ubah.mutateAsync({
					id: idUbah,
					judul,
					deskripsi,
					target: nominal,
					tenggat,
					bank_tujuan: bank,
					nomor_tujuan: nomor,
					kontak_penanggung_jawab: kontak,
					diperbarui_pada: donasi?.diperbarui_pada ?? "",
				});
			} else {
				await buat.mutateAsync({
					judul,
					deskripsi,
					target: nominal,
					tenggat,
					bank_tujuan: bank,
					nomor_tujuan: nomor,
					kontak_penanggung_jawab: kontak,
				});
			}
			onOpenChange(false);
		} catch (e) {
			// Pesan dari server sudah manusiawi (409 konflik versi, 422 validasi).
			const pesan =
				(e as { response?: { data?: { error?: { message?: string } } } })
					?.response?.data?.error?.message ?? "Gagal menyimpan donasi.";
			setError(pesan);
		} finally {
			setPending(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{ubah ? "Ubah donasi" : "Buka donasi baru"}</DialogTitle>
					<DialogDescription>
						Donasi tercatat terpisah dari kas RT. Yang dihitung hanya donasi
						yang sudah kamu verifikasi.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor="d-judul">Judul kegiatan</Label>
						<Input
							id="d-judul"
							value={judul}
							onChange={(e) => setJudul(e.target.value)}
							placeholder="Donasi 17 Agustus"
							maxLength={80}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="d-deskripsi">Keterangan (opsional)</Label>
						<Textarea
							id="d-deskripsi"
							value={deskripsi}
							onChange={(e) => setDeskripsi(e.target.value)}
							placeholder="Untuk apa dananya dipakai"
							maxLength={500}
							rows={3}
						/>
					</div>
					<div className="grid gap-3 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="d-target">Target (Rp)</Label>
							<Input
								id="d-target"
								inputMode="numeric"
								value={target}
								onChange={(e) =>
									setTarget(e.target.value.replace(/[^\d]/g, ""))
								}
								placeholder="5000000"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="d-tenggat">Tenggat (opsional)</Label>
							<Input
								id="d-tenggat"
								type="date"
								value={tenggat}
								onChange={(e) => setTenggat(e.target.value)}
							/>
						</div>
					</div>
					{/* Dua field, bukan satu (25 Sep 2026). Warga mengetik ulang nomor
					    ini di aplikasi bank, jadi nomornya harus berdiri sendiri —
					    satu kolom gabungan "BCA 1234567890" membuat nomornya
					    tercampur nama bank waktu disalin. */}
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
						<div className="space-y-1.5">
							<Label htmlFor="d-bank">Bank / e-wallet</Label>
							<Input
								id="d-bank"
								value={bank}
								onChange={(e) => setBank(e.target.value)}
								placeholder="BCA"
								maxLength={60}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="d-nomor">Nomor rekening / e-wallet</Label>
							<Input
								id="d-nomor"
								value={nomor}
								onChange={(e) => setNomor(e.target.value)}
								placeholder="1234567890 a/n Kas RT"
								maxLength={40}
							/>
						</div>
					</div>
					<p className="text-muted-foreground text-xs">
						Ditampilkan ke warga saat berdonasi, lengkap dengan tombol salin.
						Tanpa ini warga dapat nominal yang harus ditransfer tapi tidak tahu
						ke mana.
					</p>
					<div className="space-y-1.5">
						<Label htmlFor="d-kontak">Kontak penanggung jawab (opsional)</Label>
						<Input
							id="d-kontak"
							value={kontak}
							onChange={(e) => setKontak(e.target.value)}
							placeholder="0812xxxx (Bendahara)"
							maxLength={100}
						/>
					</div>

					<GalatForm pesan={error} />
				</div>

				<DialogFooter>
					<Button
						variant="ghost"
						onClick={() => onOpenChange(false)}
						disabled={pending}
					>
						Batal
					</Button>
					<Button onClick={kirim} disabled={pending}>
						{pending ? <Loader2 className="size-4 animate-spin" /> : null}
						{ubah ? "Simpan" : "Buka donasi"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
