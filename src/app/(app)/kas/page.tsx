
import Link from "next/link";
import { redirect } from "next/navigation";
import { KasDirectory } from "@/components/kas/kas-directory";
import { Kosong } from "@/components/shared/state";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";

/**
 * /kas — buku kas RT (PRD Kas & Iuran v1.0 §4.1).
 *
 * Pengurus-only di fase ini: warga baru mendapat jalur read-only di Fase C
 * (`/kas-saya` + `/kas/publik`) dengan bentuk respons sendiri yang membuang
 * kolom operasional (§6). Guard halaman ini mencerminkan guard API-nya —
 * menyembunyikan menu saja bukan kontrol akses.
 */
export default async function KasPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return (
			<Kosong
				ikon="kas"
				judul="Hanya pengurus RT yang dapat melihat buku kas."
				petunjuk="Buku kas hanya bisa dibaca pengurus RT."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Kas Warga</h1>
				<p className="text-muted-foreground text-sm">
					Catatan uang masuk dan keluar RT. Transaksi tidak bisa dihapus — yang
					salah dikoreksi dengan entri balik, supaya buku tetap bisa diperiksa.
				</p>
				<p className="text-muted-foreground text-sm">
					Uang{" "}
					<span className="font-medium">donasi kegiatan dicatat terpisah</span>{" "}
					dari buku ini. Lihat{" "}
					<Link className="underline" href="/donasi">
						Donasi Kegiatan
					</Link>
					.
				</p>
			</div>
			<KasDirectory />
		</div>
	);
}
