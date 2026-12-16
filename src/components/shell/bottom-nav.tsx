"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IkonNav } from "@/components/shell/ikon-nav";
import { isActive, type NavIconName } from "@/components/shell/nav-items";
import { cn } from "@/lib/utils";

export type BottomNavItem = {
	href: string;
	label: string;
	/** Nama ikon — string, bukan komponen (lihat nav-items.ts). */
	icon: NavIconName;
	badge?: number;
	/** Akun belum disetujui → tampil tapi tidak bisa dibuka. */
	terkunci?: boolean;
};

/**
 * Native-app-style bottom tab bar (mobile only; desktop keeps the sidebar).
 * Shows the primary destinations flattened from the shell nav, capped at 4 so
 * the row stays legible on small phones. Respects the iOS home-indicator safe
 * area.
 *
 * ponytail: no scroll-to-hide or press animation — add later if the app grows
 * more than a handful of top-level tabs.
 */
export function BottomNav({ items }: { items: BottomNavItem[] }) {
	const pathname = usePathname();
	const tabs = items.slice(0, 4);

	return (
		<nav
			aria-label="Navigasi utama"
			className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur md:hidden"
			style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
		>
			<ul className="flex h-16 items-stretch">
				{tabs.map((item) => {
					const active = isActive(pathname, item.href);
					const isi = (
						<>
							{active && !item.terkunci ? (
								<span className="-translate-x-1/2 absolute top-0 left-1/2 h-0.5 w-8 rounded-b-full bg-primary" />
							) : null}
							<span className="relative">
								<IkonNav nama={item.icon} className="size-[22px]" />
								{item.badge ? (
									<span className="-right-2 -top-1.5 absolute grid min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-semibold text-white">
										{item.badge}
									</span>
								) : null}
							</span>
							<span className="max-w-full truncate">{item.label}</span>
						</>
					);
					// Tab terkunci (akun belum disetujui): dirender sebagai
					// elemen non-navigasi supaya tetap terlihat.
					if (item.terkunci) {
						return (
							<li key={item.href} className="flex-1">
								<span
									aria-disabled="true"
									title="Menunggu verifikasi akun"
									className="flex h-full cursor-not-allowed flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground/45"
								>
									{isi}
								</span>
							</li>
						);
					}
					return (
						<li key={item.href} className="flex-1">
							<Link
								href={item.href}
								aria-current={active ? "page" : undefined}
								className={cn(
									"relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-all active:scale-90",
									active
										? "text-primary"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{isi}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
