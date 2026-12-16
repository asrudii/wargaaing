"use client";

import { useMemo, useState } from "react";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
import {
	type AksiSurat,
	SuratAksiDialog,
} from "@/components/surat/surat-aksi-dialog";
import { SuratCard } from "@/components/surat/surat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type SuratRow, useSuratList } from "@/lib/queries/surat";

const PAGE_SIZE = 10;

/**
 * Antrean permohonan surat (PRD §4.3). Tab default = "Perlu Ditinjau":
 * yang pertama dilihat pengurus harus antrean kerja, bukan seluruh riwayat.
 */
export function SuratDirectory() {
	const { data, isLoading, isError, error, refetch } = useSuratList();
	const [q, setQ] = useState("");
	const [shown, setShown] = useState(PAGE_SIZE);
	const [target, setTarget] = useState<SuratRow | null>(null);
	const [aksi, setAksi] = useState<AksiSurat | null>(null);

	const rows = data ?? [];
	const menunggu = useMemo(
		() => rows.filter((r) => r.status_surat === "MENUNGGU"),
		[rows],
	);

	const filter = (list: SuratRow[]) => {
		const s = q.trim().toLowerCase();
		if (!s) return list;
		return list.filter((r) =>
			[r.nomor_tiket, r.jenis_surat, r.nama_pemohon, r.keperluan, r.nomor_surat]
				.join(" ")
				.toLowerCase()
				.includes(s),
		);
	};

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return (
			<Galat
				judul="Gagal memuat permohonan surat."
				pesan={error instanceof Error ? error.message : undefined}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const openDialog = (r: SuratRow) => (a: AksiSurat) => {
		setTarget(r);
		setAksi(a);
	};

	const renderList = (list: SuratRow[], emptyLabel: string) => {
		const filtered = filter(list);
		if (filtered.length === 0)
			return <Kosong ikon="surat" judul={emptyLabel} />;
		const page = filtered.slice(0, shown);
		return (
			<div className="space-y-3">
				{page.map((r) => (
					<SuratCard key={r.id_surat} r={r} onAksi={openDialog(r)} />
				))}
				{filtered.length > page.length ? (
					<Button
						variant="outline"
						className="h-11 w-full"
						onClick={() => setShown((n) => n + PAGE_SIZE)}
					>
						Tampilkan {Math.min(PAGE_SIZE, filtered.length - page.length)} lagi
					</Button>
				) : null}
			</div>
		);
	};

	return (
		// Sama seperti antrean aduan: kartunya berisi teks keperluan.
		<div className="max-w-3xl space-y-4">
			<Input
				value={q}
				onChange={(e) => {
					setQ(e.target.value);
					setShown(PAGE_SIZE);
				}}
				placeholder="Cari tiket, jenis surat, nama, atau keperluan…"
				className="h-11"
				aria-label="Cari permohonan surat"
			/>

			<Tabs defaultValue="menunggu">
				<TabsList className="w-full">
					<TabsTrigger value="menunggu" className="flex-1">
						Perlu Ditinjau
						{menunggu.length > 0 ? ` (${menunggu.length})` : ""}
					</TabsTrigger>
					<TabsTrigger value="semua" className="flex-1">
						Semua Surat
					</TabsTrigger>
				</TabsList>

				<TabsContent value="menunggu" className="mt-4">
					{renderList(
						menunggu,
						"Tidak ada permohonan yang menunggu. Antrean bersih.",
					)}
				</TabsContent>
				<TabsContent value="semua" className="mt-4">
					{renderList(rows, "Belum ada permohonan surat dari warga.")}
				</TabsContent>
			</Tabs>

			<SuratAksiDialog
				surat={target}
				aksi={aksi}
				onClose={() => {
					setTarget(null);
					setAksi(null);
				}}
			/>
		</div>
	);
}
