"use client";

import { useMemo, useState } from "react";
import { AduanAksiDialog } from "@/components/pengaduan/aduan-aksi-dialog";
import { AduanCard } from "@/components/pengaduan/aduan-card";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type AduanRow, usePengaduanList } from "@/lib/queries/pengaduan";

const PAGE_SIZE = 10;

type Aksi = "DIPROSES" | "SELESAI" | "DITOLAK";

/**
 * Antrean aduan pengurus (PRD §5.4). Tab default = "Perlu Ditangani":
 * antrean kerja harus jadi yang pertama dilihat, bukan daftar semua aduan.
 */
export function PengaduanDirectory() {
	const { data, isLoading, isError, error, refetch } = usePengaduanList();
	const [q, setQ] = useState("");
	const [shown, setShown] = useState(PAGE_SIZE);
	const [target, setTarget] = useState<AduanRow | null>(null);
	const [aksi, setAksi] = useState<Aksi | null>(null);

	const rows = data ?? [];
	const terbuka = useMemo(
		() =>
			rows.filter(
				(r) => r.status_aduan === "BARU" || r.status_aduan === "DIPROSES",
			),
		[rows],
	);

	const filter = (list: AduanRow[]) => {
		const s = q.trim().toLowerCase();
		if (!s) return list;
		return list.filter((r) =>
			[r.nomor_tiket, r.kategori, r.lokasi, r.isi_aduan, r.nama_pelapor]
				.join(" ")
				.toLowerCase()
				.includes(s),
		);
	};

	if (isLoading) return <TableSkeleton />;

	if (isError) {
		return (
			<Galat
				judul="Gagal memuat aduan."
				pesan={error instanceof Error ? error.message : undefined}
				onCobaLagi={() => refetch()}
			/>
		);
	}

	const openDialog = (r: AduanRow) => (a: Aksi) => {
		setTarget(r);
		setAksi(a);
	};

	const renderList = (list: AduanRow[], emptyLabel: string) => {
		const filtered = filter(list);
		if (filtered.length === 0)
			return <Kosong ikon="aduan" judul={emptyLabel} />;
		const page = filtered.slice(0, shown);
		return (
			<div className="space-y-3">
				{page.map((r) => (
					<AduanCard key={r.id_pengaduan} r={r} onAksi={openDialog(r)} />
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
		// Kartu aduan memuat paragraf bebas: lebar bacanya dibatasi walau
		// kolom halamannya lebih lebar.
		<div className="max-w-3xl space-y-4">
			<Input
				value={q}
				onChange={(e) => {
					setQ(e.target.value);
					setShown(PAGE_SIZE);
				}}
				placeholder="Cari tiket, kategori, lokasi, atau isi aduan…"
				className="h-11"
				aria-label="Cari aduan"
			/>

			<Tabs defaultValue="terbuka">
				<TabsList className="w-full">
					<TabsTrigger value="terbuka" className="flex-1">
						Perlu Ditangani
						{terbuka.length > 0 ? ` (${terbuka.length})` : ""}
					</TabsTrigger>
					<TabsTrigger value="semua" className="flex-1">
						Semua Aduan
					</TabsTrigger>
				</TabsList>

				<TabsContent value="terbuka" className="mt-4">
					{renderList(
						terbuka,
						"Tidak ada aduan yang perlu ditangani. Antrean bersih.",
					)}
				</TabsContent>
				<TabsContent value="semua" className="mt-4">
					{renderList(rows, "Belum ada aduan masuk dari warga.")}
				</TabsContent>
			</Tabs>

			<AduanAksiDialog
				aduan={target}
				aksi={aksi}
				onClose={() => {
					setTarget(null);
					setAksi(null);
				}}
			/>
		</div>
	);
}
