"use client";

import { Bell, CheckCircle2, ChevronRight, XCircle } from "lucide-react";
import Link from "next/link";
import type { Notifikasi } from "@/lib/services/notifikasi";
import { cn } from "@/lib/utils";

/**
 * Ikon dipilih DI SINI, di sisi klien, dari `nada` (string).
 *
 * Sebelumnya panel ini Server Component dan menyimpan komponen lucide di dalam
 * objek `GAYA` (`{ icon: Bell }`) lalu merendernya sebagai `<g.icon />`. Komponen
 * React adalah FUNGSI, dan fungsi tidak boleh menyeberang batas server→client:
 * React melempar "Functions cannot be passed directly to Client Components"
 * (React #441, digest 3472734815 di produksi) begitu panel ini punya item.
 *
 * Gejalanya menipu: halaman gagal total, Splash "Memuat…" tidak pernah hilang,
 * dan form login tak ter-hydrate. Hanya muncul saat ADA notifikasi — jadi untuk
 * `rw` (punya antrean/berita lintas-RT) hampir selalu, untuk warga baru tidak.
 *
 * `nada` adalah string, jadi ia aman menyeberang batas. Pemetaan nada→ikon
 * dilakukan di klien.
 */
const IKON: Record<Notifikasi["nada"], React.ElementType> = {
	kerja: Bell,
	baik: CheckCircle2,
	tolak: XCircle,
};

const GAYA: Record<Notifikasi["nada"], { chip: string; ring: string }> = {
	kerja: {
		chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
		ring: "border-amber-500/40 bg-amber-500/5",
	},
	baik: {
		chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
		ring: "border-emerald-500/40 bg-emerald-500/5",
	},
	tolak: {
		chip: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
		ring: "border-rose-500/40 bg-rose-500/5",
	},
};

/** Daftar notifikasi yang sudah disusun server — hanya data, tanpa fungsi. */
export function NotifikasiDaftar({ items }: { items: Notifikasi[] }) {
	if (items.length === 0) return null;

	return (
		<section aria-label="Notifikasi">
			<h2 className="mb-2.5 flex items-center gap-2 font-medium text-muted-foreground text-sm">
				Notifikasi
				<span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
					{items.length}
				</span>
			</h2>
			<ul className="space-y-2">
				{items.map((n) => {
					const g = GAYA[n.nada];
					const Icon = IKON[n.nada];
					return (
						<li key={n.id}>
							<Link
								href={n.href}
								className={cn(
									"flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-accent/40 active:scale-[0.99]",
									g.ring,
								)}
							>
								<span
									className={cn(
										"grid size-9 shrink-0 place-items-center rounded-lg",
										g.chip,
									)}
								>
									<Icon className="size-[18px]" />
								</span>
								<div className="min-w-0 flex-1">
									<p className="font-medium text-sm">{n.judul}</p>
									<p className="text-muted-foreground text-xs">{n.detail}</p>
								</div>
								<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
							</Link>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
