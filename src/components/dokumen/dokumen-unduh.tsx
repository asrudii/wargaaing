"use client";

import { Download, FileStack, Printer } from "lucide-react";
import { useCetakDokumen } from "@/components/dokumen/use-cetak-dokumen";
import { Galat, Kosong, Memuat, Peringatan } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useDokumenList } from "@/lib/queries/dokumen";
import { ukuranBerkas } from "@/lib/utils";

/**
 * Daflar dokumen yang boleh diunduh — dipakai DUA tempat:
 *
 * 1. `/dokumen` (dalam aplikasi, sudah masuk) — menampilkan `publik` + `warga`.
 * 2. `/dokumen` di LUAR grup `(app)` alias halaman publik — tanpa akun, hanya
 *    `publik`. Diatur lewat prop `hanyaPublik`.
 *
 * Udi 2026-09-25 memutuskan /formulir dihapus dan dokumen jadi satu jenis;
 * bagian unduhan ini pindah ke sini. Udi 2026-09-28 menambahkan bahwa di form
 * unggah SUDAH ada pilihan publik — dan keluhannya benar: pilihan itu tidak
 * pernah ada di kode, dan halaman publiknya pun tidak pernah dibuat. Itu yang
 * ditambal di sini.
 *
 * Penyaringan dilakukan SERVER (`GET /api/v1/dokumen`) dan diulang di sini
 * (§7 aturan 4) — komponen ini juga dipakai pengurus, jadi tidak boleh
 * bergantung pada satu pemeriksaan saja.
 */
export function DokumenUnduh({
	hanyaPublik = false,
}: {
	/** true = hanya dokumen `publik` (halaman tanpa akun). */
	hanyaPublik?: boolean;
}) {
	const { data, isLoading, isError, refetch } = useDokumenList();
	const { cetak, mencetak, galat: galatCetak } = useCetakDokumen();

	if (isLoading) return <Memuat label="Memuat dokumen…" />;
	if (isError)
		return <Galat judul="Gagal memuat dokumen." onCobaLagi={() => refetch()} />;

	// Aturan akses, satu tempat:
	//   hanyaPublik (halaman tanpa akun) -> hanya `publik`
	//   sudah masuk                       -> `publik` + `warga`
	// Dokumen `pengurus` tak pernah sampai ke sini (disaring server).
	const bisaDiunduh = (data?.dokumen ?? []).filter((d) => {
		if (!d.isAktif) return false;
		if (hanyaPublik) return d.visibilitas === "publik";
		return d.visibilitas !== "pengurus";
	});

	if (bisaDiunduh.length === 0) {
		return (
			<Kosong
				ikon="berkas"
				judul={
					hanyaPublik ? "Belum ada dokumen publik." : "Belum ada dokumen."
				}
				petunjuk={
					hanyaPublik
						? "Pengurus RT belum mengunggah berkas yang dibuka untuk umum."
						: "Pengurus RT belum mengunggah berkas apa pun untuk warga."
				}
			/>
		);
	}

	return (
		<div className="space-y-3">
			{galatCetak ? <Peringatan>{galatCetak}</Peringatan> : null}
			<ul className="grid gap-3 md:grid-cols-2 md:gap-4">
				{bisaDiunduh.map((d) => (
					<li key={d.idDokumen} className="md:h-full">
						<Card className="h-full">
							<CardContent className="flex h-full flex-col p-4 md:p-5">
								<div className="flex items-start gap-3">
									<div className="grid size-10 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
										<FileStack className="size-5" />
									</div>
									<div className="min-w-0 flex-1">
										<h3 className="font-medium leading-snug">{d.judul}</h3>
										{d.deskripsi ? (
											<p className="mt-1 text-muted-foreground text-sm">
												{d.deskripsi}
											</p>
										) : null}
										<p className="mt-1.5 text-muted-foreground text-xs">
											{d.namaFile} · {ukuranBerkas(d.ukuranBytes)}
										</p>
									</div>
								</div>
								{/* Unduhan lewat route ber-guard, BUKAN link penyimpanan:
							    objeknya privat, dan berkasnya dikirim sebagai
							    `attachment` supaya PDF berisi JS tidak pernah
							    dirender di origin aplikasi ini. */}
								<div className="mt-auto flex gap-2 pt-3">
									<Button asChild className="h-11 flex-1">
										{/* Tanpa `?rt=`: dokumen SHARED lintas RT, jadi
										    route unduh mencari dokumennya sendiri dan
										    hanya memeriksa visibilitas. */}
										<a
											href={`/api/v1/dokumen/${encodeURIComponent(d.idDokumen)}/unduh`}
											download
										>
											<Download className="size-4" /> Unduh
										</a>
									</Button>
									<Button
										type="button"
										variant="outline"
										className="h-11 flex-1"
										onClick={() => cetak(d.idDokumen, d.judul)}
										disabled={mencetak === d.idDokumen}
									>
										<Printer className="size-4" />
										{mencetak === d.idDokumen ? "Menyiapkan…" : "Cetak"}
									</Button>
								</div>
							</CardContent>
						</Card>
					</li>
				))}
			</ul>
		</div>
	);
}
