"use client";

import Link from "next/link";
import { useState } from "react";
import { DonasiCard } from "@/components/donasi/donasi-card";
import { KontribusiFormDialog } from "@/components/donasi/kontribusi-form-dialog";
import { Galat, Kosong, Memuat } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { useDonasiList } from "@/lib/queries/donasi";

/**
 * Daftar donasi untuk WARGA (§7) — hanya melihat dan menyatakan donasi.
 *
 * Kegiatan yang ditutup tetap ditampilkan (beserta hasil akhirnya); yang
 * hilang hanya tombol donasinya. Transparansi justru inti halaman ini.
 */
export function DonasiWargaDirectory() {
	const { data, isLoading, isError, refetch } = useDonasiList();
	const [donasi, setDonasi] = useState<{
		id: string;
		bank?: string;
		nomor?: string;
	} | null>(null);

	if (isLoading) {
		return <Memuat label="Memuat donasi…" />;
	}
	if (isError) {
		return (
			<Galat judul="Gagal memuat daftar donasi." onCobaLagi={() => refetch()} />
		);
	}

	const items = data ?? [];

	if (items.length === 0) {
		return (
			<Kosong
				ikon="donasi"
				judul="Belum ada kegiatan donasi di RT ini."
				petunjuk="Buka satu untuk 17 Agustus atau perbaikan masjid."
			/>
		);
	}

	return (
		<div className="space-y-3">
			{items.map((it) => (
				<DonasiCard
					key={it.row.id_donasi}
					item={it}
					aksi={
						<>
							{it.bisaTerimaDonasi ? (
								<Button
									size="sm"
									onClick={() =>
										setDonasi({
											id: it.row.id_donasi,
											bank: it.row.bank_tujuan,
											nomor: it.row.nomor_tujuan,
										})
									}
								>
									Saya mau berdonasi
								</Button>
							) : null}
							<Button size="sm" variant="outline" asChild>
								<Link href={`/donasi/${it.row.id_donasi}`}>Lihat rincian</Link>
							</Button>
						</>
					}
				/>
			))}

			{donasi ? (
				<KontribusiFormDialog
					idDonasi={donasi.id}
					bankTujuan={donasi.bank}
					nomorTujuan={donasi.nomor}
					open={!!donasi}
					onOpenChange={(v) => !v && setDonasi(null)}
				/>
			) : null}
		</div>
	);
}
