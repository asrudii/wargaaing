"use client";

import { Eye, MoreVertical, Pencil, Search, Users } from "lucide-react";
import Link from "next/link";
import { useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { FilterBar } from "@/components/shared/filter-bar";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { MobileList, MobileListCard } from "@/components/shared/mobile-list";
import { NikMasked } from "@/components/shared/nik-masked";
import { Galat, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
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
import { useWargaList, type WargaRow } from "@/lib/queries/warga";
import { STATUS } from "@/lib/services/status";
import { umur } from "@/lib/utils";

const UMUR_OPTS = [
	{ value: "semua", label: "Semua umur" },
	{ value: "balita", label: "Balita 0–5" },
	{ value: "anak", label: "Anak 6–17" },
	{ value: "dewasa", label: "Dewasa 18–59" },
	{ value: "lansia", label: "Lansia 60+" },
] as const;

const JK_OPTS = [
	{ value: "semua", label: "Semua" },
	{ value: "Laki-laki", label: "Laki-laki" },
	{ value: "Perempuan", label: "Perempuan" },
] as const;

const TINGGAL_OPTS = [
	{ value: "semua", label: "Semua status" },
	{ value: "Tinggal di RT", label: "Tinggal di RT" },
	{ value: "Pindah", label: "Pindah" },
	{ value: "Meninggal", label: "Meninggal" },
] as const;

// Sortable columns (key → header). NIK excluded on purpose (masked).
// No verification column: only verified warga are listed here.
const COLS = [
	{ key: "nama_lengkap", label: "Nama", sortable: true, cls: "" },
	{ key: "nik", label: "NIK", sortable: false, cls: "hidden lg:table-cell" },
	// Hanya terisi di mode agregat (`aggregateFlat` menempel `_nama_rt`).
	// Di mode RT tunggal kolomnya kosong, jadi selnya mengosongkan diri —
	// tanpa penanda asal, baris dari RT berbeda tercampur tanpa bisa dibedakan.
	{ key: "_nama_rt", label: "RT", sortable: true, cls: "hidden md:table-cell" },
	{ key: "no_kk", label: "No. KK", sortable: true, cls: "" },
	{
		key: "status_hubungan_dalam_keluarga",
		label: "Hubungan",
		sortable: true,
		cls: "hidden lg:table-cell",
	},
	{
		key: "status_tinggal",
		label: "Status Tinggal",
		sortable: true,
		cls: "hidden lg:table-cell",
	},
] as const;

const PAGE_SIZE = 20;

/** Row actions (Detail/Edit) — pola RowMenu KK list. Tanpa Hapus: warga
    keluar register lewat status tinggal (Pindah/Meninggal), bukan delete. */
function WargaRowMenu({ id }: { id: string }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size="icon"
					variant="ghost"
					aria-label="Aksi"
					className="size-8"
				>
					<MoreVertical className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<Link href={`/warga/${id}`}>
						<Eye /> Detail
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href={`/warga/${id}/edit`}>
						<Pencil /> Edit
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function inBracket(age: number | null, bracket: string): boolean {
	if (age === null) return bracket === "semua";
	switch (bracket) {
		case "balita":
			return age <= 5;
		case "anak":
			return age >= 6 && age <= 17;
		case "dewasa":
			return age >= 18 && age <= 59;
		case "lansia":
			return age >= 60;
		default:
			return true;
	}
}

/**
 * Warga directory: instant search + chip filters served from the cached
 * snapshot (§7.6, 0 API calls), with client-side sort. Search & filters live in
 * the URL (nuqs) so a filtered view is shareable.
 *
 * Paging differs per form factor: phones get an incremental "Muat lebih
 * banyak" (thumb-friendly, keeps scroll position), desktop keeps numbered
 * pages next to the table.
 *
 * ponytail: hand-rolled sort/paginate over a small cached array (few hundred
 * rows). Swap in a virtualized/table lib only if the RT ever exceeds a few
 * thousand active warga — not the case for a single RT.
 */
export function WargaTable() {
	const { data, isLoading, error, refetch } = useWargaList();
	const [q, setQ] = useQueryState("q", { defaultValue: "" });
	const [umurBracket, setUmur] = useQueryState("umur", {
		defaultValue: "semua",
	});
	const [jk, setJk] = useQueryState("jk", { defaultValue: "semua" });
	const [tinggal, setTinggal] = useQueryState("tinggal", {
		defaultValue: "semua",
	});
	const [sortKey, setSortKey] = useState<string>("nama_lengkap");
	const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
	const [page, setPage] = useState(0);
	const [shown, setShown] = useState(PAGE_SIZE);

	const filterActive =
		Boolean(q) ||
		umurBracket !== "semua" ||
		jk !== "semua" ||
		tinggal !== "semua";

	/** Reset paging whenever the result set changes under us. */
	function resetPaging() {
		setPage(0);
		setShown(PAGE_SIZE);
	}

	const rows = useMemo(() => {
		const all = data ?? [];
		const needle = q.trim().toLowerCase();
		const now = new Date();
		const filtered = all.filter((r) => {
			// Only verified warga appear here; unverified live in the KK
			// verification tab until a pengurus approves them.
			if (r.status_verifikasi !== STATUS.TERVERIFIKASI) return false;
			if (!inBracket(umur(r.tanggal_lahir, now), umurBracket)) return false;
			if (jk !== "semua" && r.jenis_kelamin !== jk) return false;
			if (tinggal !== "semua" && r.status_tinggal !== tinggal) return false;
			if (!needle) return true;
			return [r.nama_lengkap, r.nik, r.no_kk, r.alamat]
				.filter(Boolean)
				.some((v) => v.toLowerCase().includes(needle));
		});
		const sorted = [...filtered].sort((a, b) => {
			const av = (a[sortKey] ?? "").toString();
			const bv = (b[sortKey] ?? "").toString();
			const cmp = av.localeCompare(bv, "id", { numeric: true });
			return sortDir === "asc" ? cmp : -cmp;
		});
		return sorted;
	}, [data, q, umurBracket, jk, tinggal, sortKey, sortDir]);

	const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1);
	const clampedPage = Math.min(page, pageCount - 1);
	const pageRows = rows.slice(
		clampedPage * PAGE_SIZE,
		clampedPage * PAGE_SIZE + PAGE_SIZE,
	);
	// Mobile list grows instead of paging.
	const mobileRows = rows.slice(0, shown);
	const hasMore = shown < rows.length;

	function toggleSort(key: string) {
		if (sortKey === key) {
			setSortDir((d) => (d === "asc" ? "desc" : "asc"));
		} else {
			setSortKey(key);
			setSortDir("asc");
		}
		resetPaging();
	}

	if (error) {
		// <Kosong> tampak persis seperti "tidak ada warga" — kegagalan baca
		// jadi tak bisa dibedakan dari data kosong. Pakai <Galat> supaya
		// pengurus tahu data GAGAL dimuat, bukan tidak ada.
		return (
			<Galat judul="Gagal memuat data warga." onCobaLagi={() => refetch()} />
		);
	}

	return (
		<div className="space-y-4">
			<FilterBar
				count={rows.length}
				unit="warga"
				groups={[
					{
						id: "umur",
						label: "Umur",
						options: UMUR_OPTS,
						value: umurBracket,
						onChange: (v) => {
							setUmur(v === "semua" ? null : v);
							resetPaging();
						},
					},
					{
						id: "jk",
						label: "Jenis kelamin",
						options: JK_OPTS,
						value: jk,
						onChange: (v) => {
							setJk(v === "semua" ? null : v);
							resetPaging();
						},
					},
					{
						id: "tinggal",
						label: "Status tinggal",
						options: TINGGAL_OPTS,
						value: tinggal,
						onChange: (v) => {
							setTinggal(v === "semua" ? null : v);
							resetPaging();
						},
					},
				]}
			>
				<Input
					placeholder="Cari nama, NIK, no. KK…"
					value={q}
					onChange={(e) => {
						setQ(e.target.value || null);
						resetPaging();
					}}
					className="h-9 md:max-w-sm"
				/>
			</FilterBar>

			{isLoading ? (
				<TableSkeleton rows={8} cols={COLS.length} />
			) : rows.length === 0 ? (
				<Kosong
					ikon={filterActive ? Search : Users}
					judul={
						filterActive ? "Tidak ada hasil." : "Belum ada warga terverifikasi."
					}
				/>
			) : (
				<>
					{/* Phones: tappable cards + incremental load. Tables need either
					    hidden columns or horizontal scrolling, both poor on a narrow
					    screen; numbered paging is fiddly with a thumb. */}
					<div className="space-y-3 md:hidden">
						<MobileList>
							{mobileRows.map((r: WargaRow) => (
								<MobileListCard
									key={r.id_warga}
									href={`/warga/${r.id_warga}`}
									title={r.nama_lengkap}
									subtitle={
										<>
											{r._nama_rt ? `${r._nama_rt} · ` : ""}
											{r.status_hubungan_dalam_keluarga}
											{r.status_tinggal ? ` · ${r.status_tinggal}` : ""}
										</>
									}
									meta={
										<span className="text-muted-foreground text-xs tabular-nums">
											NIK <NikMasked nik={r.nik} />
										</span>
									}
									trailing={<WargaRowMenu id={r.id_warga} />}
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
								Semua {rows.length} warga sudah ditampilkan.
							</p>
						)}
					</div>

					<div className="hidden md:block">
						<Table>
							<TableHeader>
								<TableRow>
									{COLS.map((c) => (
										<TableHead
											key={c.key}
											aria-sort={
												sortKey === c.key
													? sortDir === "asc"
														? "ascending"
														: "descending"
													: undefined
											}
											aria-label={
												c.sortable && sortKey === c.key
													? `${c.label}, sedang urut ${sortDir === "asc" ? "naik" : "turun"}`
													: undefined
											}
											className={`${c.cls} ${c.sortable ? "cursor-pointer select-none" : ""}`}
											onClick={c.sortable ? () => toggleSort(c.key) : undefined}
										>
											{c.label}
											{sortKey === c.key
												? sortDir === "asc"
													? " ▲"
													: " ▼"
												: ""}
										</TableHead>
									))}
									<TableHead className="sr-only">Aksi</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{pageRows.map((r: WargaRow) => (
									<TableRow key={r.id_warga}>
										<TableCell className="font-medium">
											{r.nama_lengkap}
										</TableCell>
										<TableCell className="hidden tabular-nums lg:table-cell">
											<NikMasked nik={r.nik} />
										</TableCell>
										<TableCell className="hidden text-muted-foreground md:table-cell">
											{r._nama_rt || r._id_rt}
										</TableCell>
										<TableCell className="tabular-nums">{r.no_kk}</TableCell>
										<TableCell className="hidden lg:table-cell">
											{r.status_hubungan_dalam_keluarga}
										</TableCell>
										<TableCell className="hidden lg:table-cell">
											{r.status_tinggal}
										</TableCell>
										<TableCell className="text-right">
											<WargaRowMenu id={r.id_warga} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>

						<div className="mt-4 flex items-center justify-end gap-2 text-sm">
							<Button
								size="sm"
								variant="outline"
								disabled={clampedPage === 0}
								onClick={() => setPage((p) => Math.max(p - 1, 0))}
							>
								Sebelumnya
							</Button>
							<span className="text-muted-foreground">
								Hal {clampedPage + 1} / {pageCount}
							</span>
							<Button
								size="sm"
								variant="outline"
								disabled={clampedPage >= pageCount - 1}
								onClick={() => setPage((p) => Math.min(p + 1, pageCount - 1))}
							>
								Berikutnya
							</Button>
						</div>
					</div>
				</>
			)}
		</div>
	);
}
