"use client";

import Link from "next/link";
import { IkonNav } from "@/components/shell/ikon-nav";
import { sections } from "@/components/shell/nav-items";
import { cn } from "@/lib/utils";

/**
 * App-launcher style menu grid on the home screen (mobile-first). Distinct
 * from the KPI stat cards: vertical icon tiles, so it reads as "menu" not
 * "numbers". Hidden on desktop, where the sidebar lists everything.
 *
 * Satu kisi datar tanpa sekat: menunya sedikit, dan judul bagian di sini
 * cuma menambah tinggi scroll tanpa membantu siapa pun menemukan apa pun.
 */
export function HomeMenuGrid({
	pengurus,
	superadmin,
	bisaApprove = false,
	kelolaAkun = false,
	rw = false,
}: {
	pengurus: boolean;
	superadmin: boolean;
	bisaApprove?: boolean;
	kelolaAkun?: boolean;
	rw?: boolean;
}) {
	const items = sections(pengurus, superadmin, bisaApprove, "", kelolaAkun, rw)
		.flatMap((s) => s.items)
		.filter((it) => it.href !== "/dashboard"); // no self-link to the dashboard

	if (items.length === 0) return null;

	return (
		<div className="md:hidden">
			<h2 className="mb-3 font-medium text-muted-foreground text-sm">Menu</h2>
			<div className="grid grid-cols-4 gap-2">
				{items.map((it) => (
					<Link
						key={it.href}
						href={it.href}
						className="group flex flex-col items-center gap-1.5 rounded-2xl bg-card p-2.5 transition-all active:scale-95"
					>
						<span
							className={cn(
								"grid size-12 place-items-center rounded-2xl transition-transform group-hover:scale-105",
								it.tone ?? "bg-muted text-muted-foreground",
							)}
						>
							<IkonNav nama={it.icon} className="size-6" />
						</span>
						<span className="line-clamp-2 text-center font-medium text-[11px] leading-tight">
							{it.label}
						</span>
					</Link>
				))}
			</div>
		</div>
	);
}
