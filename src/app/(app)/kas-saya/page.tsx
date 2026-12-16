
import { redirect } from "next/navigation";
import { KasPublik } from "@/components/kas/kas-publik";
import { Kosong } from "@/components/shared/state";
import { auth } from "@/lib/auth";

/**
 * /kas-saya — transparansi kas untuk WARGA (PRD Kas §7.1).
 *
 * Read-only. Pengurus diarahkan ke /kas yang punya jalur tulis — dua halaman
 * terpisah supaya bentuk responsnya tak tercampur (jalur warga membuang
 * kolom operasional, §6).
 */
export default async function KasSayaPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!session.user.idRt) {
		return (
			<Kosong
				ikon="kas"
				judul="Akunmu belum terhubung ke RT mana pun."
				petunjuk="Hubungi pengurus RT supaya akunmu ditautkan. Setelah itu buku kas muncul di sini."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Kas Warga</h1>
				<p className="text-muted-foreground text-sm">
					Catatan uang masuk dan keluar RT kamu. Transaksi tidak bisa dihapus —
					yang salah dikoreksi dengan entri balik, supaya buku tetap bisa
					diperiksa.
				</p>
			</div>
			<KasPublik />
		</div>
	);
}
