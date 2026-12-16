"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	type FilterKas,
	JENIS_KAS,
	type JenisKas,
	KATEGORI_KAS,
} from "@/lib/schemas/kas";
import { formatTanggalId } from "@/lib/services/tanggal";
import { cn } from "@/lib/utils";

/**
 * Filter buku kas (permintaan Udi 2026-09-23): satu tombol popover berisi
 * jenis, kategori, dan rentang tanggal. Rentang tanggal pakai `<input
 * type="date">`, sama seperti form Catat kas: konsisten dalam satu halaman, dan
 * nilainya sudah YYYY-MM-DD (bentuk yang dibaca server).
 *
 * Ini SATU-SATUNYA kontrol periode di halaman kas. Penggeser bulan yang dulu
 * ada di sebelahnya DIBUANG (2026-10-17, permintaan Udi) — dua kontrol periode
 * yang saling menimpa membuat buku kosong tanpa sebab yang terbaca, dan
 * penggesernya sendiri salah bulan di WIB.
 */

/** "OPERASIONAL" → "operasional" — label yang sama dengan kartu transaksi. */
function labelKategori(k: string): string {
	return k.replace(/_/g, " ").toLowerCase();
}

/**
 * Rentang tanggal sebagai teks yang dibaca manusia: "1 Oktober 2026 – 31
 * Oktober 2026". Satu sisi saja tetap terbaca ("sejak …" / "sampai …"), dan
 * tanpa kedua sisi hasilnya "" — pemanggil yang memutuskan arti "tanpa
 * rentang", bukan fungsi ini.
 *
 * Nilai ISO mentah ("2026-10-01 – 2026-10-31") pernah tampil langsung di pil
 * saringan dan di kartu ringkasan. Itu bentuk yang dikirim ke server, bukan
 * bentuk yang dibaca pengurus.
 */
export function labelRentang(dari?: string, sampai?: string): string {
	// Tanggal tak terbaca jatuh ke nilai mentahnya: pil yang menampilkan
	// "sejak " (kosong) lebih membingungkan daripada yang menampilkan isinya.
	const t = (iso: string) => formatTanggalId(iso) || iso;
	if (dari && sampai) return `${t(dari)} – ${t(sampai)}`;
	if (dari) return `sejak ${t(dari)}`;
	if (sampai) return `sampai ${t(sampai)}`;
	return "";
}

/**
 * Pilihan kategori mengikuti jenis: "KEGIATAN" bukan pemasukan. Saat jenis
 * diganti dan kategori terpilih jadi mustahil, kategori itu DIBUANG — kalau
 * dibiarkan, permintaan terkirim dengan kombinasi yang tak pernah cocok dan
 * pengurus melihat buku kosong tanpa tahu sebabnya.
 */
export function KasFilter({
	filter,
	onChange,
	defaultFilter,
}: {
	filter: FilterKas;
	onChange: (f: FilterKas) => void;
	/**
	 * Kalau diisi, "Reset" kembali KE SINI alih-alih ke keadaan kosong. Halaman
	 * kas membuka saringan bulan berjalan, dan "reset" yang membuang bulan itu
	 * melempar pengurus ke seluruh buku — bukan kembali ke tampilan awal.
	 * Melepas pil rentang tetap cara melihat seluruh buku.
	 */
	defaultFilter?: FilterKas;
}) {
	const [open, setOpen] = useState(false);
	const kategoriOpsi = filter.jenis
		? KATEGORI_KAS[filter.jenis as JenisKas]
		: [...new Set(Object.values(KATEGORI_KAS).flat())];

	const aktif = [
		filter.jenis,
		filter.kategori,
		filter.dari || filter.sampai ? "rentang" : undefined,
	].filter(Boolean).length;

	// Rentang terbalik = buku kosong tanpa sebab yang kelihatan. Server
	// membandingkan tanggal sebagai teks ISO (inklusif), jadi `dari` yang
	// melewati `sampai` tak pernah cocok dengan satu baris pun.
	const terbalik = Boolean(
		filter.dari && filter.sampai && filter.dari > filter.sampai,
	);

	function setJenis(j: string) {
		const jenis = filter.jenis === j ? undefined : j;
		const sah = jenis ? KATEGORI_KAS[jenis as JenisKas] : undefined;
		onChange({
			...filter,
			jenis,
			kategori:
				filter.kategori && sah && !sah.includes(filter.kategori)
					? undefined
					: filter.kategori,
		});
	}

	function setRentang(kunci: "dari" | "sampai", nilai: string) {
		onChange({ ...filter, [kunci]: nilai || undefined });
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					className="h-9 shrink-0"
					aria-label="Filter kas"
				>
					<SlidersHorizontal className="size-4" />
					Filter
					{aktif > 0 ? (
						<span className="grid size-5 place-items-center rounded-full bg-primary font-semibold text-[11px] text-primary-foreground">
							{aktif}
						</span>
					) : null}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-3">
				<div className="space-y-3">
					<div className="space-y-1.5">
						<p className="font-medium text-muted-foreground text-xs">Jenis</p>
						<div className="flex flex-wrap gap-1.5">
							{JENIS_KAS.map((j) => (
								<button
									key={j}
									type="button"
									onClick={() => setJenis(j)}
									aria-pressed={filter.jenis === j}
									className={cn(
										"rounded-full border px-2.5 py-1 font-medium text-xs transition-colors",
										filter.jenis === j
											? "border-primary bg-primary text-primary-foreground"
											: "border-border text-muted-foreground hover:bg-accent",
									)}
								>
									{j === "MASUK" ? "Masuk" : "Keluar"}
								</button>
							))}
						</div>
					</div>

					<div className="space-y-1.5">
						<p className="font-medium text-muted-foreground text-xs">
							Kategori
						</p>
						<div className="flex flex-wrap gap-1.5">
							{kategoriOpsi.map((k) => (
								<button
									key={k}
									type="button"
									onClick={() =>
										onChange({
											...filter,
											kategori: filter.kategori === k ? undefined : k,
										})
									}
									aria-pressed={filter.kategori === k}
									className={cn(
										"rounded-full border px-2.5 py-1 font-medium text-xs transition-colors",
										filter.kategori === k
											? "border-primary bg-primary text-primary-foreground"
											: "border-border text-muted-foreground hover:bg-accent",
									)}
								>
									{labelKategori(k)}
								</button>
							))}
						</div>
					</div>

					<div className="space-y-1.5">
						<p className="font-medium text-muted-foreground text-xs">
							Rentang tanggal
						</p>
						{/* Bertumpuk, bukan berdampingan: `<input type="date">` butuh
						    ~140px untuk memuat "dd/mm/yyyy" + ikon kalender, sedangkan
						    setengah lebar popover hanya ~116px — dua kolom memotong
						    placeholder dan memaksa pemisah "s/d" patah jadi dua baris. */}
						<div className="grid gap-1.5">
							<div className="grid grid-cols-[3.25rem_1fr] items-center gap-2">
								<Label
									className="text-muted-foreground text-xs"
									htmlFor="kas-dari"
								>
									Dari
								</Label>
								<Input
									id="kas-dari"
									type="date"
									value={filter.dari ?? ""}
									onChange={(e) => setRentang("dari", e.target.value)}
									className="h-9 w-full"
								/>
							</div>
							<div className="grid grid-cols-[3.25rem_1fr] items-center gap-2">
								<Label
									className="text-muted-foreground text-xs"
									htmlFor="kas-sampai"
								>
									Sampai
								</Label>
								<Input
									id="kas-sampai"
									type="date"
									value={filter.sampai ?? ""}
									onChange={(e) => setRentang("sampai", e.target.value)}
									className="h-9 w-full"
								/>
							</div>
						</div>
						{terbalik ? (
							<p className="text-destructive text-xs">
								Tanggal "Dari" melewati "Sampai" — bukunya kosong.
							</p>
						) : null}
					</div>

					<div className="flex items-center justify-end border-t pt-2">
						<Button
							size="sm"
							variant="ghost"
							className="h-7 px-2"
							disabled={aktif === 0}
							onClick={() =>
								onChange(
									defaultFilter
										? { ...defaultFilter }
										: {
												...filter,
												jenis: undefined,
												kategori: undefined,
												dari: undefined,
												sampai: undefined,
											},
								)
							}
						>
							Reset
						</Button>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	);
}

/**
 * Saringan yang sedang berlaku, sebagai pil yang bisa dilepas satu per satu —
 * supaya "buku kosong" tak pernah jadi misteri. Rentang tanggal ditampilkan
 * dalam bentuk yang dibaca manusia (lihat `labelRentang`).
 */
export function KasFilterPil({
	filter,
	onChange,
}: {
	filter: FilterKas;
	onChange: (f: FilterKas) => void;
}) {
	const pil: { kunci: keyof FilterKas; label: string }[] = [];
	if (filter.jenis) {
		pil.push({
			kunci: "jenis",
			label: filter.jenis === "MASUK" ? "Masuk" : "Keluar",
		});
	}
	if (filter.kategori) {
		pil.push({ kunci: "kategori", label: labelKategori(filter.kategori) });
	}
	if (filter.dari || filter.sampai) {
		pil.push({
			kunci: "dari",
			label: labelRentang(filter.dari, filter.sampai),
		});
	}

	if (pil.length === 0) return null;

	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{pil.map((p) => (
				<button
					key={p.kunci}
					type="button"
					onClick={() =>
						onChange(
							p.kunci === "dari"
								? { ...filter, dari: undefined, sampai: undefined }
								: { ...filter, [p.kunci]: undefined },
						)
					}
					className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground text-xs hover:bg-secondary/70"
				>
					{p.label}
					<X className="size-3" />
				</button>
			))}
		</div>
	);
}
