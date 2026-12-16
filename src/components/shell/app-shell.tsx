"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BottomNav, type BottomNavItem } from "@/components/shell/bottom-nav";
import { IkonNav } from "@/components/shell/ikon-nav";
import { bottomItems, isActive, sections } from "@/components/shell/nav-items";
import { UserMenu } from "@/components/shell/user-menu";
import { SuperadminRtSwitcher } from "@/components/tenant/superadmin-rt-switcher";
import type { AccountStatus } from "@/lib/auth";
import { useBranding } from "@/lib/queries/branding";
import { cn } from "@/lib/utils";

export function AppShell({
	children,
	name,
	role,
	pengurus,
	superadmin,
	bisaApprove = false,
	kelolaAkun = false,
	rw = false,
	signOutAction,
	rtName = "",
	statusAkun = "aktif",
	footer,
}: {
	children: React.ReactNode;
	name: string;
	role: string;
	pengurus: boolean;
	superadmin: boolean;
	bisaApprove?: boolean;
	/** Boleh membuka /akun (§5.2) — Ketua/Sekretaris RT maupun superadmin. */
	kelolaAkun?: boolean;
	/** Pengurus RW — melihat /kas-rw (rekap gabungan), tanpa kewenangan RT. */
	rw?: boolean;
	signOutAction: () => Promise<void>;
	rtName?: string;
	/** `pending`/`ditolak` → sidebar tetap tampil, tapi menu dikunci. */
	statusAkun?: AccountStatus;
	/**
	 * Kaki halaman, dikirim dari layout (komponen SERVER) sebagai node.
	 *
	 * Kenapa prop, bukan impor: `SiteFooter` memuat `TombolDonasi` — komponen
	 * server. Komponen klien (file ini) tidak boleh mengimpornya; React akan
	 * memperlakukannya sebagai komponen klien dan rantai servernya putus.
	 *
	 * Kenapa hanya dari `md`: di HP bottom-bar yang memegang ruang bawah. Udi
	 * 2026-10-19: "kecuali halaman dashboard mobile karena ada button navbar
	 * jadi ngga ada footer".
	 */
	footer?: React.ReactNode;
}) {
	const pathname = usePathname();
	const branding = useBranding();
	const nav = sections(
		pengurus,
		superadmin,
		bisaApprove,
		rtName,
		kelolaAkun,
		rw,
	);

	// Akun yang belum disetujui melihat shell utuh (bukan layar terpisah),
	// tapi hanya `/dashboard` yang bisa dibuka. Menu tetap TAMPIL — tidak
	// disembunyikan — supaya warga tahu apa saja yang menunggu setelah
	// disetujui; `KunciHalaman` menjaga URL yang diketik manual.
	const terkunci = statusAkun !== "aktif";
	const bolehBuka = (href: string) => !terkunci || href === "/dashboard";

	// Sidebar badge: pending-account count. Dilihat siapa pun yang boleh
	// menyetujui (Ketua/Sekretaris), bukan cuma superadmin — merekalah yang
	// mengerjakan antreannya.
	const { data: pending } = useQuery({
		queryKey: ["users", "pending-count"],
		queryFn: async () => {
			const res = await fetch("/api/v1/users/pending-count");
			if (!res.ok) return { count: 0 };
			return (await res.json()).data as { count: number };
		},
		// Akun yang belum disetujui tidak berwenang menghitung antrean —
		// server menolaknya (403), jadi jangan dipanggil sama sekali.
		enabled: !terkunci && (superadmin || bisaApprove),
		refetchInterval: 60_000,
	});
	const pendingCount = pending?.count ?? 0;

	/** Menu mana yang memakai lonceng pendaftar. */
	const pakaiBadge = (href: string) =>
		href === "/pendaftar" || (href === "/akun" && !bisaApprove);

	// Mobile bottom bar: only the important daily destinations (flagged in the
	// nav model), so it stays uncrowded. Everything else lives on the home
	// menu grid — the hamburger drawer is gone on mobile.
	const bottom: BottomNavItem[] = bottomItems(
		pengurus,
		superadmin,
		bisaApprove,
		kelolaAkun,
		rw,
	).map((it) => ({
		href: it.href,
		label: it.label,
		icon: it.icon,
		badge: pakaiBadge(it.href) ? pendingCount : undefined,
		terkunci: !bolehBuka(it.href),
	}));

	const SidebarBody = () => (
		<div className="flex h-full flex-col">
			<div className="flex h-16 items-center border-b px-6">
				{/* Logo is the way home, as on every other site. */}
				<Link
					href="/dashboard"
					className="-m-1.5 flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-accent"
				>
					<div className="grid size-9 place-items-center overflow-hidden rounded-lg">
						<Image
							src={branding.logoUrl || "/logo.png"}
							alt={`Logo ${branding.name}`}
							width={36}
							height={36}
						/>
					</div>
					<div className="leading-tight">
						<p className="font-semibold">{branding.name}</p>
						<p className="text-[11px] text-muted-foreground">
							Layanan Wargi Daya Mekar
						</p>
					</div>
				</Link>
			</div>

			<nav className="flex-1 overflow-y-auto px-3 py-4">
				{nav.map((section) => (
					<div key={section.title} className="mb-4">
						<p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
							{section.title}
						</p>
						<div className="flex flex-col gap-0.5">
							{section.items.map((item) => {
								const active = isActive(pathname, item.href);
								const isi = (
									<>
										{active ? (
											<span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
										) : null}
										<IkonNav
											nama={item.icon}
											className="size-[18px] shrink-0"
										/>
										<span className="flex-1">{item.label}</span>
										{pakaiBadge(item.href) && pendingCount > 0 ? (
											<span className="grid min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">
												{pendingCount}
											</span>
										) : null}
									</>
								);
								// Akun belum disetujui: menu tetap TAMPIL (warga tahu
								// apa yang menunggu), tapi tidak bisa dibuka.
								if (!bolehBuka(item.href)) {
									return (
										<span
											key={item.href}
											aria-disabled="true"
											title="Menunggu verifikasi akun"
											className="relative flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-muted-foreground/45 text-sm font-medium"
										>
											{isi}
										</span>
									);
								}
								return (
									<Link
										key={item.href}
										href={item.href}
										aria-current={active ? "page" : undefined}
										className={cn(
											"relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
											active
												? "bg-accent text-accent-foreground"
												: "text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground",
										)}
									>
										{isi}
									</Link>
								);
							})}
						</div>
					</div>
				))}
			</nav>
		</div>
	);

	return (
		<div className="flex min-h-full">
			{/* Desktop sidebar */}
			<aside className="hidden w-64 shrink-0 border-r bg-card md:block">
				<div className="sticky top-0 h-screen">
					<SidebarBody />
				</div>
			</aside>

			{/* Mobile drawer removed: on phones the bottom bar handles the
			    important destinations and the home menu grid covers the rest. */}

			{/* Main column */}
			<div className="flex min-w-0 flex-1 flex-col">
				<header className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b bg-background/95 px-4 backdrop-blur">
					{/* Logo shown on mobile only (desktop has it in the sidebar), and
					    it links home — the one nav affordance users expect everywhere. */}
					<Link
						href="/dashboard"
						className="-m-1 flex items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-accent md:hidden"
					>
						<div className="grid size-8 place-items-center overflow-hidden rounded-lg">
							<Image
								src={branding.logoUrl || "/logo.png"}
								alt={`Logo ${branding.name}`}
								width={32}
								height={32}
							/>
						</div>
						<span className="text-lg font-semibold">{branding.name}</span>
					</Link>
					<div className="ml-auto flex items-center gap-2">
						{superadmin && !pengurus ? null : null}
						{/* Switcher RT: pengelola (superadmin tanpa RT tetap) dan pengurus
						    RW. Daftar pilihannya disaring server per peran — rw hanya
						    melihat RT di wilayahnya, jadi komponennya sama. */}
						{superadmin || rw ? <SuperadminRtSwitcher /> : null}
						<UserMenu name={name} role={role} signOutAction={signOutAction} />
					</div>
				</header>
				{/* pb: clear the fixed bottom bar (h-16 + safe area) with breathing
				    room; desktop has no bottom bar so it resets at md. */}
				<main className="flex-1 p-4 pb-[calc(env(safe-area-inset-bottom)+7.5rem)] sm:p-6 md:pb-6">
					<div className="mx-auto w-full md:max-w-none">{children}</div>
				</main>
				{/* Kaki halaman — komponen yang SAMA dengan halaman publik, dikirim
					    layout sebagai prop (lihat tipe `footer` di atas). Di HP tidak ada
					    footer: bottom-bar yang memegang ruang bawah (Udi 2026-10-19). */}
				{footer ? <div className="hidden md:block">{footer}</div> : null}
			</div>

			<BottomNav items={bottom} />
		</div>
	);
}
