"use client";

import { Eye, MoreVertical, Pencil, Search, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { MobileList, MobileListCard } from "@/components/shared/mobile-list";
import { Galat, Kosong } from "@/components/shared/state";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api/client";
import {
	type KeluargaRow,
	useDeleteKeluarga,
	useKeluargaList,
} from "@/lib/queries/keluarga";
import { perluDitindak, STATUS } from "@/lib/services/status";
import { VerifikasiCard } from "./verifikasi-card";

const PAGE_SIZE = 20;

/** Row actions (Detail/Edit/Hapus) — shared by the mobile card and the table. */
function RowMenu({ r, onDelete }: { r: KeluargaRow; onDelete: () => void }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button size="icon" variant="ghost" aria-label="Aksi">
					<MoreVertical className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent>
				<DropdownMenuItem asChild>
					<Link href={`/keluarga/${r.id_keluarga}`}>
						<Eye /> Detail
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={`/keluarga/${r.id_keluarga}/edit`}>
						<Pencil /> Edit
					</Link>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onSelect={onDelete}>
					<Trash2 /> Hapus
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * KK register with two tabs from one cached list:
 * - "Semua KK": only verified KK (rows still under review live in the other
 *   tab, so the register stays clean — no status column needed).
 * - "Perlu Ditindak": everything that is NOT verified yet, with a badge count.
 *   Dulu tab ini hanya menyaring MENUNGGU, sehingga KK berstatus
 *   "PERLU PERBAIKAN" tidak muncul di tab mana pun — pengurus kehilangan
 *   daftar tindak lanjutnya (laporan 12 Sep).
 */
export function KeluargaDirectory() {
	const { data, isLoading, error, refetch } = useKeluargaList();
	const [tab, setTab] = useQueryState("tab", { defaultValue: "semua" });
	const [q, setQ] = useQueryState("q", { defaultValue: "" });
	const del = useDeleteKeluarga();
	const [target, setTarget] = useState<KeluargaRow | null>(null);
	const [shown, setShown] = useState(PAGE_SIZE);

	const all = useMemo(() => data ?? [], [data]);
	const pending = useMemo(
		() => all.filter((r) => perluDitindak(r.status_verifikasi)),
		[all],
	);
	// Verified-only register (unverified KK are hidden here).
	const verified = useMemo(
		() => all.filter((r) => r.status_verifikasi === STATUS.TERVERIFIKASI),
		[all],
	);

	const rows = useMemo(() => {
		const needle = q.trim().toLowerCase();
		if (!needle) return verified;
		return verified.filter((r) =>
			[r.no_kk, r.nama_kepala_keluarga, r.alamat, r.blok_gang]
				.filter(Boolean)
				.some((v) => v.toLowerCase().includes(needle)),
		);
	}, [verified, q]);

	const mobileRows = rows.slice(0, shown);
	const hasMore = shown < rows.length;
	const filterActive = Boolean(q);

	function onDelete() {
		if (!target) return;
		del.mutate(
			{ id: target.id_keluarga, version: target.diperbarui_pada || "*" },
			{
				onSuccess: () => {
					toast.success("KK diarsipkan.");
					setTarget(null);
				},
				onError: (e) => {
					if (e instanceof ApiError && e.code === "CONFLICT") {
						toast.error("Data baru saja diubah orang lain. Muat ulang dulu.");
					} else {
						toast.error("Gagal menghapus. Coba lagi.");
					}
				},
			},
		);
	}

	if (error) {
		// Tanpa tombol, satu kegagalan baca (mis. kuota Sheets habis) membuat
		// halaman buntu: pengurus hanya bisa menebak harus me-refresh. Pola sama
		// dengan surat-directory & pengaduan-directory.
		return <Galat judul="Gagal memuat data KK." onCobaLagi={() => refetch()} />;
	}

	return (
		<Tabs value={tab} onValueChange={setTab} className="space-y-4">
			<TabsList>
				<TabsTrigger value="semua">Semua KK</TabsTrigger>
				<TabsTrigger value="verifikasi">
					Perlu Ditindak
					{pending.length > 0 ? (
						<span className="grid min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">
							{pending.length}
						</span>
					) : null}
				</TabsTrigger>
			</TabsList>

			<TabsContent value="semua" className="space-y-4">
				{/* Search only: an RT register is browsed by name/address, and blok
				    is already searchable as free text. */}
				<Input
					placeholder="Cari no. KK, kepala keluarga, alamat…"
					value={q}
					onChange={(e) => {
						setQ(e.target.value || null);
						setShown(PAGE_SIZE);
					}}
					className="h-9 md:max-w-sm"
				/>

				{isLoading ? (
					<TableSkeleton rows={8} cols={5} />
				) : rows.length === 0 ? (
					<Kosong
						ikon={filterActive ? Search : Users}
						judul={
							filterActive ? "Tidak ada hasil." : "Belum ada KK terverifikasi."
						}
					/>
				) : (
					<>
						{/* Phones: tappable cards + incremental load; the row menu stays
						    reachable. */}
						<div className="space-y-3 md:hidden">
							<MobileList>
								{mobileRows.map((r) => (
									<MobileListCard
										key={r.id_keluarga}
										href={`/keluarga/${r.id_keluarga}`}
										title={r.nama_kepala_keluarga}
										subtitle={
											<>
												{r._nama_rt ? `${r._nama_rt} · ` : ""}
												{r.alamat}
												{r.blok_gang ? ` (${r.blok_gang})` : ""}
											</>
										}
										meta={
											<span className="text-muted-foreground text-xs tabular-nums">
												{r.no_kk} · {r.jumlah_anggota} anggota
											</span>
										}
										trailing={<RowMenu r={r} onDelete={() => setTarget(r)} />}
									/>
								))}
							</MobileList>
							{hasMore ? (
								<Button
									variant="outline"
									className="h-11 w-full"
									onClick={() => setShown((s) => s + PAGE_SIZE)}
								>
									Muat lebih banyak ({rows.length - shown} lagi)
								</Button>
							) : (
								<p className="text-center text-muted-foreground text-xs">
									Semua {rows.length} KK sudah ditampilkan.
								</p>
							)}
						</div>

						<Table className="hidden md:table">
							<TableHeader>
								<TableRow>
									<TableHead>No. KK</TableHead>
									<TableHead>Kepala Keluarga</TableHead>
									<TableHead className="hidden md:table-cell">Alamat</TableHead>
									{/* Terisi hanya di mode agregat (`_nama_rt` dari aggregateFlat).
									    Tanpa ini baris dari RT berbeda tercampur tanpa penanda. */}
									<TableHead className="hidden md:table-cell">RT</TableHead>
									<TableHead className="hidden sm:table-cell">
										Anggota
									</TableHead>
									<TableHead className="text-right">Aksi</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map((r) => (
									<TableRow key={r.id_keluarga}>
										<TableCell className="tabular-nums">{r.no_kk}</TableCell>
										<TableCell className="font-medium">
											{r.nama_kepala_keluarga}
											{/* Address + member count collapse under the name on phones. */}
											<span className="mt-0.5 block text-muted-foreground text-xs md:hidden">
												{r.alamat}
												{r.blok_gang ? ` (${r.blok_gang})` : ""} ·{" "}
												{r.jumlah_anggota} anggota
											</span>
										</TableCell>
										<TableCell className="hidden max-w-xs truncate md:table-cell">
											{r.alamat}
											{r.blok_gang ? ` (${r.blok_gang})` : ""}
										</TableCell>
										<TableCell className="hidden text-muted-foreground md:table-cell">
											{r._nama_rt || r._id_rt}
										</TableCell>
										<TableCell className="hidden sm:table-cell">
											{r.jumlah_anggota}
										</TableCell>
										<TableCell className="text-right">
											<RowMenu r={r} onDelete={() => setTarget(r)} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						{/* Count belongs under the list, not beside the search box: it
						    describes the result set, and on phones it was squeezing the
						    input. Desktop only — mobile already says it under the cards. */}
						<p className="hidden text-muted-foreground text-xs md:block">
							{rows.length} KK
						</p>
					</>
				)}
			</TabsContent>

			<TabsContent value="verifikasi">
				{isLoading ? (
					<TableSkeleton rows={4} cols={3} />
				) : pending.length === 0 ? (
					<Kosong
						ikon="berhasil"
						judul="Tidak ada KK yang perlu ditindak."
						petunjuk="Antrean verifikasi bersih."
					/>
				) : (
					<div className="space-y-3">
						{pending.map((kk) => (
							<VerifikasiCard key={kk.id_keluarga} kk={kk} showDetailLink />
						))}
					</div>
				)}
			</TabsContent>

			<AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Hapus KK ini?</AlertDialogTitle>
						<AlertDialogDescription>
							KK <strong>{target?.no_kk}</strong> (
							{target?.nama_kepala_keluarga}) dan {target?.jumlah_anggota}{" "}
							anggotanya akan diarsipkan (tidak aktif). Data tetap tersimpan dan
							bisa dipulihkan lewat spreadsheet. Lanjut?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={del.isPending}>
							Batal
						</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={del.isPending}
							onClick={(e) => {
								e.preventDefault();
								onDelete();
							}}
						>
							{del.isPending ? "Menghapus…" : "Ya, hapus"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Tabs>
	);
}
