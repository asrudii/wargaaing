"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DonasiCard } from "@/components/donasi/donasi-card";
import { DonasiFormDialog } from "@/components/donasi/donasi-form-dialog";
import { Galat, Kosong, Memuat } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { type DonasiRow, useDonasiList } from "@/lib/queries/donasi";

/**
 * Daftar donasi untuk PENGURUS (§4.1): membuat, mengubah, membuka/menutup.
 * Detail per kegiatan (verifikasi donasi masuk) ada di halaman terpisah.
 */
export function DonasiDirectory() {
	const [form, setForm] = useState<{ open: boolean; row: DonasiRow | null }>({
		open: false,
		row: null,
	});
	const { data, isLoading, isError, error, refetch, isFetching } =
		useDonasiList();

	if (isLoading) {
		return <Memuat label="Memuat donasi…" />;
	}
	if (isError) {
		return (
			<Galat
				judul="Gagal memuat daftar donasi."
				pesan={(error as Error)?.message}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const items = data ?? [];

	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between gap-2">
				<p className="text-muted-foreground text-sm">
					{items.length > 0 ? `${items.length} kegiatan donasi` : ""}
				</p>
				<div className="flex gap-2">
					{items.length > 0 ? (
						<Button
							variant="ghost"
							size="sm"
							onClick={() => refetch()}
							disabled={isFetching}
						>
							Muat ulang
						</Button>
					) : null}
					<Button size="sm" onClick={() => setForm({ open: true, row: null })}>
						<Plus className="size-4" />
						Buka donasi
					</Button>
				</div>
			</div>

			{items.length === 0 ? (
				<Kosong
					ikon="donasi"
					judul="Belum ada kegiatan donasi."
					petunjuk="Buka satu untuk 17 Agustus atau perbaikan masjid."
				/>
			) : (
				<div className="space-y-3">
					{items.map((it) => (
						<DonasiCard
							key={it.row.id_donasi}
							item={it}
							aksi={
								<>
									<Button size="sm" variant="outline" asChild>
										<Link href={`/donasi/${it.row.id_donasi}`}>
											Kelola donasi masuk
										</Link>
									</Button>
									<Button
										size="sm"
										variant="ghost"
										onClick={() => setForm({ open: true, row: it.row })}
									>
										Ubah
									</Button>
								</>
							}
						/>
					))}
				</div>
			)}

			<DonasiFormDialog
				open={form.open}
				donasi={form.row}
				onOpenChange={(v) => setForm({ open: v, row: v ? form.row : null })}
			/>
		</div>
	);
}
