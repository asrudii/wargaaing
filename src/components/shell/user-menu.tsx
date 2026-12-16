"use client";

import { BookOpen, LogOut, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function initials(name: string): string {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase())
			.join("") || "?"
	);
}

/**
 * Header avatar button + dropdown (Profil, Pengaturan, Keluar) — the common
 * app pattern. signOutAction is a server action passed from the layout.
 */
export function UserMenu({
	name,
	role,
	signOutAction,
}: {
	name: string;
	role: string;
	signOutAction: () => Promise<void>;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label="Menu akun"
				className="grid size-9 place-items-center rounded-full bg-primary font-semibold text-sm text-primary-foreground outline-none ring-offset-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
			>
				{initials(name)}
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-56">
				<div className="px-2 py-1.5">
					<p className="truncate font-medium text-sm">{name}</p>
					<p className="truncate text-muted-foreground text-xs capitalize">
						{role}
					</p>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href="/profil">
						<UserRound /> Profil
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href="/pengaturan">
						<Settings /> Pengaturan
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					{/* Ke versi DI DALAM dashboard (Udi 2026-10-21: "ngga usah keluar
					    dari dashboard dulu"). `/panduan` yang publik tetap ada untuk
					    tamu yang belum punya akun. */}
					<Link href="/panduan-app">
						<BookOpen /> Panduan
					</Link>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<form action={signOutAction}>
					<DropdownMenuItem asChild variant="destructive">
						<button type="submit" className="w-full">
							<LogOut /> Keluar
						</button>
					</DropdownMenuItem>
				</form>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
