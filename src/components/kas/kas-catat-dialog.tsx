"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { useKasCatat, useKasRwCatat } from "@/lib/queries/kas";
import {
	JENIS_KAS,
	type JenisKas,
	KATEGORI_KAS,
	MAKS_KETERANGAN,
} from "@/lib/schemas/kas";

/**
 * Form catat transaksi kas (PRD §4.1 langkah 2). Bottom-line copy sengaja
 * anti-jargon (§7): "Catat uang masuk/keluar", bukan "buat jurnal entri".
 *
 * Kategori di-reset saat jenis berubah: daftar kategori sah BERBEDA per jenis,
 * dan membiarkan "KEGIATAN" tertinggal saat pindah ke MASUK akan ditolak server
 * dengan pesan yang membingungkan.
 */
export function KasCatatDialog({
	open,
	onOpenChange,
	buku = "rt",
}: {
	open: boolean;
	onOpenChange: (v: boolean) => void;
	/**
	 * Buku mana yang dicatat. `"rt"` = kas RT (default, jalur lama tak berubah);
	 * `"rw"` = buku milik RW sendiri (Udi 2026-09-28).
	 */
	buku?: "rt" | "rw";
}) {
	const [jenis, setJenis] = useState<JenisKas>("MASUK");
	const [kategori, setKategori] = useState<string>(KATEGORI_KAS.MASUK[0]);
	const [tanggal, setTanggal] = useState(() =>
		new Date().toISOString().slice(0, 10),
	);
	const [nominal, setNominal] = useState("");
	const [keterangan, setKeterangan] = useState("");
	// Kedua hook dipanggil TANPA syarat, lalu yang dipakai dipilih. Memanggil
	// hook di dalam `if`/ternari melanggar aturan hook React — dan hook-nya
	// memang murah (cuma membungkus `useMutation`).
	//
	// PENTING — jangan gabungkan hasilnya jadi satu variabel
	// (`const mutation = buku === "rw" ? mutasiRw : mutasiRt`) lalu memanggil
	// `mutation.mutate(data, { onSuccess })`. Kedua hook punya tipe input yang
	// sedikit berbeda (`useKasCatat` menerima `rt?`, `useKasRwCatat` tidak),
	// jadi variabel gabungan itu bertipe persimpangan dan TypeScript MENOLAK
	// argumen opsinya (TS2559) — dan `(e)` di `onError` jadi implisit `any`
	// (TS7006). Itu membuat `next build` gagal di Vercel, dan kegagalannya
	// SENYAP: halaman lama terus dilayani, semua balas HTTP 200.
	// `mutateAsync` tipenya seragam di keduanya, jadi aman dipakai bersama.
	const mutasiRt = useKasCatat();
	const mutasiRw = useKasRwCatat();
	const catat = buku === "rw" ? mutasiRw.mutateAsync : mutasiRt.mutateAsync;

	// Hanya untuk status tombol (`isPending`). Yang menulis datanya `catat`,
	// yang tipe pemanggilannya seragam (lihat catatan di atas).
	const sedangSimpan = buku === "rw" ? mutasiRw.isPending : mutasiRt.isPending;

	const angka = Number(nominal.replace(/\D/g, ""));
	const sah = angka > 0 && keterangan.trim().length > 0 && Boolean(tanggal);

	function gantiJenis(v: string) {
		const j = v as JenisKas;
		setJenis(j);
		setKategori(KATEGORI_KAS[j][0]);
	}

	function submit() {
		if (!sah) return;
		catat({
			tanggal,
			jenis,
			kategori,
			nominal: angka,
			keterangan: keterangan.trim(),
		})
			.then(() => {
				toast.success("Transaksi tercatat");
				setNominal("");
				setKeterangan("");
				onOpenChange(false);
			})
			.catch((e: unknown) =>
				toast.error(
					e instanceof ApiError ? e.message : "Gagal menyimpan transaksi",
				),
			);
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{buku === "rw"
							? "Catat uang masuk/keluar RW"
							: "Catat uang masuk/keluar"}
					</DialogTitle>
					<DialogDescription>
						{buku === "rw"
							? "Masuk ke buku kas RW. Tidak menyentuh buku kas RT mana pun."
							: "Transaksi tidak bisa dihapus. Salah catat dikoreksi lewat tombol Koreksi — buku tetap menyimpan jejaknya."}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="kas-jenis">Jenis</Label>
						<Select value={jenis} onValueChange={gantiJenis}>
							<SelectTrigger id="kas-jenis" className="h-11 w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent position="popper">
								<SelectItem value={JENIS_KAS[0]}>Uang masuk</SelectItem>
								<SelectItem value={JENIS_KAS[1]}>Uang keluar</SelectItem>
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-2">
						<Label htmlFor="kas-tanggal">Tanggal</Label>
						<Input
							id="kas-tanggal"
							type="date"
							value={tanggal}
							onChange={(e) => setTanggal(e.target.value)}
							className="h-11"
						/>
					</div>

					<div className="space-y-2">
						<Label htmlFor="kas-kategori">Kategori</Label>
						<Select value={kategori} onValueChange={setKategori}>
							<SelectTrigger id="kas-kategori" className="h-11 w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent position="popper">
								{KATEGORI_KAS[jenis].map((k) => (
									<SelectItem key={k} value={k}>
										{k.replace(/_/g, " ").toLowerCase()}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-2">
						<Label htmlFor="kas-nominal">Nominal (Rp)</Label>
						<Input
							id="kas-nominal"
							inputMode="numeric"
							placeholder="Contoh: 25000"
							value={nominal}
							onChange={(e) => setNominal(e.target.value.replace(/\D/g, ""))}
							className="h-11 tabular-nums"
						/>
					</div>

					<div className="space-y-2">
						<Label htmlFor="kas-ket">Keterangan</Label>
						<Textarea
							id="kas-ket"
							placeholder="Contoh: Iuran bulan September KK 001"
							maxLength={MAKS_KETERANGAN}
							value={keterangan}
							onChange={(e) => setKeterangan(e.target.value)}
						/>
					</div>
				</div>

				<DialogFooter>
					<Button
						variant="outline"
						onClick={() => onOpenChange(false)}
						className="h-11"
					>
						Batal
					</Button>
					<Button
						onClick={submit}
						disabled={!sah || sedangSimpan}
						className="h-11"
					>
						{sedangSimpan ? (
							<Loader2 className="size-4 animate-spin" />
						) : (
							"Simpan"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
