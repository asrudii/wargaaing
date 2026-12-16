"use client";

import { LogIn, UsersRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useBranding } from "@/lib/queries/branding";

/**
 * Navbar penuh untuk beranda publik: melebar sepenuh layar, menempel di atas
 * saat digulir, dengan tautan layanan di tengah dan tombol akun di kanan —
 * pola navbar web biasa, bukan potongan header di dalam kolom konten.
 *
 * Sejak 19 Okt 2026 (Udi: "gue mau menu di navigasi header dihilangkan di
 * desktop. jadi ngga banyak menu. cuma logo aja sama cta aja di navbar atas"),
 * daftar tautan layanan DIHAPUS dari navbar — desktop maupun HP. Navbar sekarang
 * hanya logo + satu CTA. Daftar layanannya tetap ada di kisi kartu beranda
 * (`LAYANAN_PUBLIK`), yang memang jadi jalan masuknya.
 */
export function PublicNavbar({ signedIn }: { signedIn: boolean }) {
	const pathname = usePathname();
	const branding = useBranding();
	// Di halaman masuk tombol ini jadi CTA kembar dengan tombol utama di kartu.
	const diHalamanMasuk = pathname === "/masuk";

	return (
		<nav className="sticky top-0 z-40 w-full border-b bg-background/85 px-5 backdrop-blur md:px-8 supports-backdrop-filter:bg-background/70">
			{/* Padding di luar, batas lebar di dalam — sama seperti PublicShell, jadi
			    isi navbar sejajar tepat dengan kolom isi halaman di bawahnya. */}
			<div className="mx-auto flex h-16 w-full items-center justify-between gap-4 md:max-w-none">
				<Link
					href="/"
					className="-m-1.5 flex shrink-0 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-accent"
				>
					<Image
						src={branding.logoUrl || "/logo.png"}
						alt={`Logo ${branding.name}`}
						width={40}
						height={40}
						priority
						className="size-9 md:size-10"
					/>
					{/* Nomor RT di navbar publik dilepas: navbar dipakai semua RT, dan
					    nilai build-time selalu menunjuk satu RT tertentu — warga RT lain
					    melihat nomor RT tetangga di kepala halaman. */}
					<span className="leading-tight">
						<span className="block font-semibold">{branding.name}</span>
						<span className="block text-[11px] text-muted-foreground">
							Layanan Warga
						</span>
					</span>
				</Link>

				{diHalamanMasuk ? null : signedIn ? (
					<Button asChild variant="outline" className="h-10 shrink-0 px-4">
						<Link href="/dashboard">
							<UsersRound className="size-4" /> Buka Aplikasi
						</Link>
					</Button>
				) : (
					<Button asChild variant="outline" className="h-10 shrink-0 px-4">
						<Link href="/masuk">
							<LogIn className="size-4" /> Masuk
						</Link>
					</Button>
				)}
			</div>
		</nav>
	);
}
