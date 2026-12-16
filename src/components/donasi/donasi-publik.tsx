"use client";

import { useEffect, useMemo, useState } from "react";
import { DonasiPublikKartu } from "@/components/donasi/donasi-publik-kartu";
import { Galat, Kosong, Memuat } from "@/components/shared/state";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { PENANDA_RW } from "@/lib/api/client";
import { useDonasiPublik } from "@/lib/queries/donasi";
import { useTenantPublik } from "@/lib/queries/tenant-publik";

/**
 * Isi `/donasi` — daftar kegiatan donasi untuk TAMU.
 *
 * Alur yang dijaga di sini:
 *  1. Tamu MEMILIH RT lebih dulu. Donasi tanpa RT tidak boleh dicatat: tanpa itu
 *     uang bisa tercatat di RT yang salah tanpa satu pun galat (alasan yang
 *     sama dengan `publicRoute` yang membalas 422 saat `?rt=` kosong).
 *  2. Kalau hanya ada SATU RT, RT itu dipilih otomatis — memaksa tamu memilih
 *     dari daftar berisi satu item hanya menambah satu langkah tanpa pilihan.
 *  3. Pilihan RT mengikuti `?rt=` kalau ada, supaya tautan yang dibagikan
 *     pengurus ("donasi RT 03: <tautan>") mendarat di RT yang benar.
 *
 * Bedanya dengan jalur warga: TIDAK ada riwayat. Riwayat menempel pada akun,
 * dan tamu tidak punya akun. Sisanya — bentuk data, aturan status, nominal —
 * sengaja sama, supaya pengurus tidak menerima dua bentuk data yang berbeda.
 */
export function DonasiPublik({ rtAwal }: { rtAwal?: string | null }) {
	const {
		data: wilayah,
		isLoading: memuatRt,
		error: galatRt,
	} = useTenantPublik();
	const daftarRt = useMemo(() => wilayah?.rt ?? [], [wilayah]);

	const [slug, setSlug] = useState<string | null>(rtAwal ?? null);

	// Wilayah RW: kegiatan MILIK RW sendiri, dipilih lewat penanda `rw:<kode>`
	// supaya halaman yang sama melayani RT dan RW (cakupan "publik" pilihan
	// Udi 2026-10-01). Deployment ini melayani satu RW (`NEXT_PUBLIC_RW`).
	const kodeRw = (process.env.NEXT_PUBLIC_RW ?? "").trim();
	const opsiRw = kodeRw ? `${PENANDA_RW}${kodeRw}` : null;

	// Pilih otomatis hanya kalau tamu BELUM menentukan pilihan. Menimpanya
	// setelah ia memilih akan mengembalikan pilihannya sendiri ke default tiap
	// kali daftar RT dimuat ulang.
	useEffect(() => {
		if (slug) return;
		if (daftarRt.length === 1) setSlug(daftarRt[0].idRt);
		else if (daftarRt.length === 0 && opsiRw) setSlug(opsiRw);
	}, [daftarRt, slug, opsiRw]);

	const {
		data: kegiatan,
		isLoading: memuatDonasi,
		error: galatDonasi,
	} = useDonasiPublik(slug);

	if (memuatRt) return <Memuat label="Memuat daftar RT…" />;
	if (galatRt) {
		return (
			<Galat
				judul="Gagal memuat daftar RT"
				pesan="Coba muat ulang halaman ini sebentar lagi."
			/>
		);
	}

	// Registry kosong = pemasangan satu RT. Pilihan tidak ditawarkan sama sekali;
	// server memakai RT bawaan untuk `?rt=` yang kosong.
	const perluPilihRt = daftarRt.length > 1 || Boolean(opsiRw);

	return (
		<div className="space-y-6">
			{perluPilihRt && (
				<div className="max-w-sm space-y-2">
					<Label htmlFor="pilih-rt-donasi">Pilih wilayah</Label>
					<Select value={slug ?? ""} onValueChange={setSlug}>
						<SelectTrigger id="pilih-rt-donasi" className="h-11 w-full">
							<SelectValue placeholder="Pilih wilayah tujuan donasi" />
						</SelectTrigger>
						<SelectContent>
							{opsiRw && (
								<SelectItem value={opsiRw}>Wilayah RW {kodeRw}</SelectItem>
							)}
							{daftarRt.map((t) => (
								<SelectItem key={t.idRt} value={t.idRt}>
									{t.namaRt}
									{t.rw ? ` — RW ${t.rw}` : ""}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<p className="text-muted-foreground text-xs">
						Donasimu dicatat di wilayah yang kamu pilih.
					</p>
				</div>
			)}

			{perluPilihRt && !slug ? (
				<Kosong
					ikon="donasi"
					judul="Pilih wilayah dulu untuk melihat kegiatannya."
					petunjuk="Daftar kegiatan donasi berbeda antar-RT (dan RW punya kegiatannya sendiri), jadi wilayahnya perlu ditentukan lebih dulu."
				/>
			) : memuatDonasi ? (
				<Memuat label="Memuat kegiatan donasi…" />
			) : galatDonasi ? (
				<Galat
					judul="Gagal memuat kegiatan donasi"
					pesan="Coba muat ulang halaman ini sebentar lagi."
				/>
			) : !kegiatan || kegiatan.length === 0 ? (
				<Kosong
					ikon="donasi"
					judul="Belum ada kegiatan donasi."
					petunjuk="Kegiatan donasi dibuka pengurus RT, mis. untuk 17 Agustus atau perbaikan masjid. Cek lagi nanti."
				/>
			) : (
				<div className="space-y-4">
					{kegiatan.map((d) => (
						<DonasiPublikKartu key={d.id} donasi={d} slugRt={slug} />
					))}
				</div>
			)}
		</div>
	);
}
