import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PanduanTabs } from "@/components/panduan/panduan-tabs";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { LAYANAN_PUBLIK } from "@/lib/layanan";

export const metadata: Metadata = {
	title: "Panduan — Dayamekar",
	description:
		"Panduan penggunaan aplikasi Dayamekar untuk warga dan pengurus RT.",
};

/** Public help page (no auth). Linked from the landing page and internal nav. */
export default async function PanduanPage() {
	const session = await auth();

	return (
		<PublicShell>
			<PublicHeader
				title={
					<span className="flex items-center gap-2">
						<BookOpen className="size-6 text-primary md:size-7" /> Panduan
						Penggunaan
					</span>
				}
				description="Cara memakai aplikasi Dayamekar. Pilih tab sesuai peranmu."
				// Yang sudah masuk dikembalikan ke aplikasi, bukan halaman depan.
				homeHref={session?.user ? "/dashboard" : "/"}
				homeLabel={
					session?.user ? "Kembali ke Dashboard" : "Kembali ke beranda"
				}
				homeLabelShort={session?.user ? "Dashboard" : "Beranda"}
			/>

			<PanduanTabs />

			<div className="mt-8 flex flex-wrap gap-2 border-t pt-6 md:mt-10 md:gap-3">
				{LAYANAN_PUBLIK.filter((it) => it.href !== "/panduan").map((it) => (
					<Button key={it.href} asChild variant="outline" size="sm">
						<Link href={it.href}>{it.label}</Link>
					</Button>
				))}
			</div>
		</PublicShell>
	);
}
