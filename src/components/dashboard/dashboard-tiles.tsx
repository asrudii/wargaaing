"use client";

import {
	AlertTriangle,
	Baby,
	Clock,
	GraduationCap,
	Home,
	UserCheck,
	Users,
	UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Galat } from "@/components/shared/state";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRingkasan } from "@/lib/queries/dashboard";
import { onRtChange } from "@/lib/tenant/rt-bus";
import { cn } from "@/lib/utils";

function Stat({
	label,
	value,
	icon: Icon,
	tone = "default",
	href,
	hint,
}: {
	label: string;
	value: string;
	icon: React.ElementType;
	tone?: "default" | "warning" | "primary";
	href?: string;
	hint?: string;
}) {
	const body = (
		<Card
			className={cn(
				"h-full gap-0 py-0 transition-all",
				href &&
					"cursor-pointer hover:border-primary/50 hover:shadow-md active:scale-[0.98]",
			)}
		>
			<CardContent className="flex h-full items-center gap-3 p-4 sm:gap-4 sm:p-5">
				<div
					className={cn(
						"grid size-10 shrink-0 place-items-center rounded-lg sm:size-11",
						tone === "warning" && "bg-destructive/10 text-destructive",
						tone === "primary" && "bg-primary/10 text-primary",
						tone === "default" && "bg-muted text-muted-foreground",
					)}
				>
					<Icon className="size-5" />
				</div>
				<div className="min-w-0">
					<p className="line-clamp-2 text-muted-foreground text-xs sm:text-sm">
						{label}
					</p>
					<p className="font-semibold text-xl tabular-nums sm:text-2xl">
						{value}
					</p>
					{hint ? (
						<p className="truncate text-muted-foreground text-xs">{hint}</p>
					) : null}
				</div>
			</CardContent>
		</Card>
	);
	return href ? (
		<Link href={href} className="block h-full">
			{body}
		</Link>
	) : (
		body
	);
}

/** Live dashboard (§7.6). Skeleton tiles while loading or switching RT. */
export function DashboardTiles() {
	const { data, isLoading, isFetching, error, refetch } = useRingkasan();

	// isLoading hanya load pertama; saat ganti RT refetch berjalan di
	// background dengan data lama masih tampil — angka RT sebelumnya jadi
	// terlihat seperti final. Tandai periode switch, tampilkan skeleton.
	const [switching, setSwitching] = useState(false);
	useEffect(() => onRtChange(() => setSwitching(true)), []);
	useEffect(() => {
		if (!isFetching) setSwitching(false);
	}, [isFetching]);

	if (error) {
		return (
			<Card>
				<CardContent className="p-6">
					<Galat judul="Gagal memuat ringkasan." onCobaLagi={() => refetch()} />
				</CardContent>
			</Card>
		);
	}

	const val = (n: number | undefined) =>
		isLoading || switching || n === undefined ? "—" : n.toLocaleString("id-ID");

	// Skeleton: beri tahu pengurus data sedang dimuat, bukan data kosong.
	// Bentuk mengikuti grid asli (2 kolom HP / 4 kolom desktop) tanpa angka
	// palsu — hanya bar placeholder di tempat angka.
	if (isLoading || switching) {
		const skelStat = () => (
			<Card className="h-full gap-0 py-0">
				<CardContent className="flex h-full items-center gap-3 p-4 sm:gap-4 sm:p-5">
					<Skeleton className="size-10 shrink-0 rounded-lg sm:size-11" />
					<div className="min-w-0 flex-1 space-y-2">
						<Skeleton className="h-3 w-3/4" />
						<Skeleton className="h-6 w-1/2" />
					</div>
				</CardContent>
			</Card>
		);
		return (
			<div className="space-y-6">
				<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
					{[0, 1, 2, 3].map((i) => (
						<div key={`stat-${i}`}>{skelStat()}</div>
					))}
				</div>
				<div>
					<Skeleton className="mb-3 h-4 w-24" />
					<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
						{[0, 1, 2, 3, 4, 5].map((i) => (
							<div key={`menu-${i}`}>{skelStat()}</div>
						))}
					</div>
				</div>
			</div>
		);
	}
	return (
		<div className="space-y-6">
			<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
				<Stat
					label="Total Kartu Keluarga"
					value={val(data?.totalKk)}
					icon={Home}
					tone="primary"
					href="/keluarga"
				/>
				<Stat
					label="Warga Aktif"
					value={val(data?.totalWarga)}
					icon={Users}
					tone="primary"
					href="/warga"
				/>
				<Stat
					label="Menunggu Verifikasi"
					value={val(data?.menungguVerifikasi)}
					icon={UserCheck}
					tone={data?.menungguVerifikasi ? "warning" : "default"}
					href="/keluarga?tab=verifikasi"
				/>
				<Stat
					label="Belum Diperbarui"
					value={val(data?.belumDiperbarui)}
					icon={AlertTriangle}
					tone={data?.belumDiperbarui ? "warning" : "default"}
					hint="lebih dari 12 bulan"
				/>
			</div>

			{/* Demographics */}
			<div>
				<h2 className="mb-3 font-medium text-muted-foreground text-sm">
					Demografi
				</h2>
				<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
					<Card className="col-span-2 gap-0 py-0 lg:col-span-1">
						<CardContent className="p-4 sm:p-5">
							<div className="mb-3 flex items-center gap-2 text-muted-foreground text-sm">
								<UsersRound className="size-4" /> Jenis Kelamin
							</div>
							<div className="flex items-end justify-between gap-2">
								<div>
									<p className="text-muted-foreground text-xs">Laki-laki</p>
									<p className="font-semibold text-2xl text-primary tabular-nums">
										{val(data?.lakiLaki)}
									</p>
								</div>
								<div className="text-right">
									<p className="text-muted-foreground text-xs">Perempuan</p>
									<p className="font-semibold text-2xl text-pink-600 tabular-nums dark:text-pink-400">
										{val(data?.perempuan)}
									</p>
								</div>
							</div>
						</CardContent>
					</Card>

					<Stat
						label="Balita"
						value={val(data?.usia.balita)}
						icon={Baby}
						hint="usia 0–5 tahun"
					/>
					<Stat
						label="Anak"
						value={val(data?.usia.anak)}
						icon={GraduationCap}
						hint="usia 6–17 tahun"
					/>
					<Stat
						label="Dewasa"
						value={val(data?.usia.dewasa)}
						icon={Users}
						hint="usia 18–59 tahun"
					/>
					<Stat
						label="Lansia"
						value={val(data?.usia.lansia)}
						icon={Clock}
						hint="usia 60+ tahun"
					/>
				</div>
			</div>
		</div>
	);
}
