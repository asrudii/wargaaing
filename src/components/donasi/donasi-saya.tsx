"use client";

import Link from "next/link";
import { Galat, GalatForm, Kosong, Memuat } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { useDonasiSaya } from "@/lib/queries/donasi";
import {
	LABEL_METODE,
	LABEL_STATUS_SAYA,
	type MetodePembayaran,
	type StatusKontribusi,
} from "@/lib/schemas/donasi";
import { rupiah } from "@/lib/utils";

/** Warna lencana per status. Literal supaya kelas Tailwind tidak dihapus. */
const NADA: Record<StatusKontribusi, string> = {
	MENUNGGU: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	DIVERIFIKASI: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
	DITOLAK: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

/**
 * "Donasi Saya" — riwayat donasi MILIK AKUN YANG LOGIN (§6.4, §8.4).
 *
 * Kartu, bukan tabel (Udi: tidak ada tabel di HP), dan daftarnya pendek: satu
 * warga, satu RT.
 *
 * Bahasa di sini SENGAJA tidak memakai istilah internal: statusnya dibaca dari
 * LABEL_STATUS_SAYA ("Menunggu dicek pengurus"), bukan dari nilai mentah
 * MENUNGGU/DIVERIFIKASI. Kolom `dibuat_oleh` tidak pernah sampai ke komponen
 * ini — server sudah membuangnya, jadi tidak ada email yang bisa bocor.
 */
export function DonasiSaya() {
	const { data, isLoading, isError, refetch } = useDonasiSaya();

	if (isLoading) return <Memuat label="Memuat donasi kamu…" />;
	if (isError) {
		return (
			<Galat judul="Gagal memuat donasi kamu." onCobaLagi={() => refetch()} />
		);
	}

	const rows = data ?? [];
	if (rows.length === 0) {
		return (
			<Kosong
				ikon="donasiWarga"
				judul="Belum ada donasi dari akunmu."
				petunjuk="Donasi yang kamu catat muncul di sini beserta statusnya."
				aksi={
					<Button asChild size="sm">
						<Link href="/donasi-warga">Lihat kegiatan donasi</Link>
					</Button>
				}
			/>
		);
	}

	return (
		<ul className="space-y-3">
			{rows.map((k) => {
				const status = k.status as StatusKontribusi;
				// Baris yang sudah dikoreksi pengurus: nominalnya ditarik kembali,
				// jadi lencananya BUKAN "Sudah diterima" — itu akan membuat warga
				// mengira uangnya masih dihitung (§6.7).
				const tercoret = k._tercoret === "TRUE";
				// Yang harus DITRANSFER: nominal + kode unik. Baris lama (sebelum
				// kode unik ada) atau TUNAI tidak punya nominal_transfer — di situ
				// nominal dasar yang benar.
				const harusnya = Number(k.nominal_transfer || k.nominal || 0);
				const metode = k.metode_pembayaran as MetodePembayaran | undefined;
				return (
					<li
						key={k.id_kontribusi}
						className={
							tercoret
								? "rounded-xl border border-dashed bg-card p-4 opacity-60"
								: "rounded-xl border bg-card p-4"
						}
					>
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0">
								{/* Judul kegiatan di atas nominal: tanpa ini satu daftar
								    berisi beberapa angka tanpa keterangan untuk apa. */}
								{k._judul_donasi ? (
									<p className="truncate font-medium text-sm">
										{k._judul_donasi}
									</p>
								) : null}
								{/* Angka utama = yang BENAR-BENAR ditransfer, sudah termasuk
								    kode unik. Itu angka yang muncul di mutasi rekening warga,
								    jadi menampilkan nominal dasar di sini membuat riwayat tak
								    pernah cocok dengan aplikasi banknya (Udi 2026-09-24). */}
								<p
									className={
										tercoret
											? "text-sm tabular-nums line-through"
											: "text-sm tabular-nums"
									}
								>
									{rupiah(harusnya)}
									{Number(k.kode_unik || 0) > 0 ? (
										<span className="ml-1.5 font-normal text-muted-foreground text-xs">
											({rupiah(Number(k.nominal || 0))} + kode {k.kode_unik})
										</span>
									) : null}
								</p>
								<p className="text-muted-foreground text-xs">
									{k.tanggal}
									{metode ? ` · ${LABEL_METODE[metode] ?? metode}` : ""}
								</p>
							</div>
							<span
								className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${tercoret ? "bg-muted text-muted-foreground" : (NADA[status] ?? "")}`}
							>
								{tercoret
									? "Dibatalkan pengurus"
									: (LABEL_STATUS_SAYA[status] ?? status)}
							</span>
						</div>

						{status === "MENUNGGU" && Number(k.kode_unik || 0) > 0 ? (
							<div className="mt-2 space-y-1 rounded-lg bg-muted/60 px-2.5 py-2 text-xs">
								<p>
									Transfer persis{" "}
									<span className="font-medium tabular-nums">
										{rupiah(harusnya)}
									</span>{" "}
									supaya pengurus bisa mencocokkan dengan mutasi rekening.
								</p>
								{/* Tujuan transfer diulang di sini, bukan cuma di dialog yang
								    sudah ditutup: warga yang menunda transfernya tidak punya
								    tempat lain untuk membacanya kembali. */}
								{k._bank_tujuan || k._nomor_tujuan ? (
									<p className="border-t pt-1 text-muted-foreground">
										Ke:{" "}
										<span className="font-medium text-foreground">
											{[k._bank_tujuan, k._nomor_tujuan]
												.filter(Boolean)
												.join(" ")}
										</span>
									</p>
								) : null}
							</div>
						) : null}

						{/* Alasan penolakan WAJIB terlihat (§6.5) — tanpa ini warga tidak
						    tahu kenapa uangnya tidak dihitung. */}
						{status === "DITOLAK" && k.catatan_pengurus ? (
							<GalatForm
								className="mt-2"
								pesan={`Catatan pengurus: ${k.catatan_pengurus}`}
							/>
						) : null}

						{/* Alasan koreksi WAJIB terlihat juga: barisnya dicoret, dan
						    baris koreksi pengurus tidak ditampilkan ke warga — tanpa
						    kalimat ini warga cuma melihat nominalnya hilang. */}
						{tercoret && k._catatan_koreksi ? (
							<GalatForm
								className="mt-2"
								pesan={`Dibatalkan pengurus: ${k._catatan_koreksi}`}
							/>
						) : null}

						{k.id_donasi ? (
							<Button asChild size="sm" variant="outline" className="mt-3">
								<Link href={`/donasi-warga/${k.id_donasi}`}>
									Lihat kegiatan
								</Link>
							</Button>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}
