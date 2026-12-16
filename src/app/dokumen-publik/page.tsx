import { FileStack } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { DokumenPublikKlien } from "@/components/dokumen/dokumen-publik-klien";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { LAYANAN_PUBLIK } from "@/lib/layanan";

export const metadata: Metadata = {
	title: "Dokumen Publik — Dayamekar",
	description:
		"Berkas yang dibuka pengurus RT untuk umum — bisa diunduh tanpa akun.",
};

/**
 * `/dokumen-publik` — daftar dokumen bertanda `publik`, TANPA AKUN.
 *
 * Ini yang menjawab keluhan Udi 2026-09-28: "upload as public di /dokumen tapi
 * tidak muncul di publik". Sebelumnya tiga hal sekaligus membuatnya mustahil:
 *   - `publik` bukan nilai yang sah (`VISIBILITAS_DOKUMEN` hanya
 *     `["warga","pengurus"]`), sehingga label "Warga (termasuk tanpa akun)"
 *     menyesatkan,
 *   - `/dokumen` duduk di grup `(app)` sehingga wajib masuk,
 *   - tak ada halaman publik yang menampilkan dokumen sama sekali.
 *
 * Dulu halaman ini menyuruh tamu memilih RT lebih dulu (`PemilihRtPublik`),
 * dan kalau hanya ada satu RT pun pemilih itu tetap muncul. Itu sisa FILTER
 * PER RT yang Udi minta dibuang 2026-09-28 — "itu dokumen shared dokumen.
 * semua pengurus boleh manage. upload delete edit. termasuk ketua RW/RT. jadi
 * tidak usah ada filter per RT". Sekarang seluruh dokumen `publik` dari
 * kumpulan bersama langsung tampil, tanpa langkah memilih RT.
 *
 * `?rt=` masih dibaca supaya tautan lama tidak pecah, tapi TIDAK dipakai
 * menyaring; lihat `DokumenPublikIsi`. Read-only: unggah/hapus tetap di
 * `/dokumen` supaya halaman publik tidak bisa jadi jalan masuk tanpa sesi.
 */
export default async function DokumenPublikPage({
	searchParams,
}: {
	searchParams: Promise<{ rt?: string }>;
}) {
	const { rt } = await searchParams;
	const session = await auth();

	return (
		<PublicShell>
			<PublicHeader
				title={
					<span className="flex items-center gap-2">
						<FileStack className="size-6 text-primary md:size-7" /> Dokumen
						Publik
					</span>
				}
				description="Berkas yang dibuka pengurus RT untuk umum. Tidak perlu akun untuk mengunduh."
				homeHref={session?.user ? "/dashboard" : "/"}
				homeLabel={
					session?.user ? "Kembali ke Dashboard" : "Kembali ke beranda"
				}
				homeLabelShort={session?.user ? "Dashboard" : "Beranda"}
			/>

			<DokumenPublikKlien rtAwal={rt ?? null} />

			<div className="mt-8 flex flex-wrap gap-2 border-t pt-6 md:mt-10 md:gap-3">
				{LAYANAN_PUBLIK.filter((it) => it.href !== "/dokumen-publik").map(
					(it) => (
						<Button key={it.href} asChild variant="outline" size="sm">
							<Link href={it.href}>{it.label}</Link>
						</Button>
					),
				)}
			</div>
		</PublicShell>
	);
}
