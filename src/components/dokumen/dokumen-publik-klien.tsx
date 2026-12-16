"use client";

import dynamic from "next/dynamic";

/**
 * Pembungkus KLIEN untuk isi `/dokumen-publik`.
 *
 * KENAPA ADA (Udi 2026-09-28 — "/dokumen-publik ngga bisa dibuka"):
 *
 * Halaman itu Server Component dan menaruh pemakai React Query langsung di
 * dalamnya. Saat prerender, Next menandai konten itu dengan
 * `<div hidden id="S:0"></div><script>$RC("B:0","S:0")</script>` — penanda
 * "belum di-reveal" — sehingga browser hanya menampilkan fallback `Memuat…`
 * selamanya dan tidak pernah menghidrasi. Gejalanya terbukti: tak ada satu pun
 * request API dari browser (`performance.getEntriesByType('resource')` kosong),
 * padahal `fetch` manual ke endpoint yang sama balas 200.
 *
 * `ssr: false` memindahkan seluruh pengambilan data ke klien sehingga streaming
 * server tidak lagi tertahan. `ssr: false` TIDAK boleh ditulis di Server
 * Component (Next menolaknya: "`ssr: false` is not allowed with `next/dynamic`
 * in Server Components"), jadi `dynamic`-nya diletakkan di berkas "use client"
 * ini.
 *
 * `rtAwal` masih diteruskan demi tautan lama `?rt=01`, tapi sejak filter per RT
 * dibuang (Udi 2026-09-28) nilainya tidak lagi menyaring — dokumen shared.
 */
const Isi = dynamic(
	() =>
		import("@/components/dokumen/dokumen-publik-isi").then(
			(m) => m.DokumenPublikIsi,
		),
	{
		ssr: false,
		loading: () => <div className="text-muted-foreground text-sm">Memuat…</div>,
	},
);

export function DokumenPublikKlien({ rtAwal }: { rtAwal: string | null }) {
	return <Isi rtAwal={rtAwal} />;
}
