import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DonasiSaya } from "@/components/donasi/donasi-saya";
import { Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";

/**
 * /donasi-saya — riwayat donasi MILIK SENDIRI (§6.4, §8.4).
 *
 * Halaman terpisah dari /donasi (pengurus) dan /donasi-warga (daftar kegiatan):
 * isinya kepemilikan, dan kepemilikan itu ditentukan email SESI di server —
 * halaman ini tidak pernah menerima email siapa pun sebagai parameter.
 */
export default async function DonasiSayaPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!session.user.idRt && session.user.role !== "superadmin") {
		return (
			<Kosong
				ikon="donasiWarga"
				judul="Akunmu belum terhubung ke RT mana pun."
				petunjuk="Hubungi pengurus RT supaya akunmu ditautkan. Setelah itu riwayat donasimu muncul di sini."
			/>
		);
	}

	// Halaman ini tidak punya entri nav sendiri — ia dicapai dari tombol riwayat
	// di halaman donasi. Tanpa tombol kembali, satu-satunya jalan pulang adalah
	// tombol back peramban, dan di PWA/standalone itu tidak selalu ada.
	const kembali = pengurusEfektif(session.user.role, session.user.status)
		? "/donasi"
		: "/donasi-warga";

	return (
		<div className="space-y-6">
			<div className="space-y-3">
				<Button asChild variant="ghost" size="sm" className="-ml-2 h-8">
					<Link href={kembali}>
						<ArrowLeft className="size-4" />
						Kembali ke Donasi
					</Link>
				</Button>
				<div>
					<h1 className="font-semibold text-2xl">Donasi Saya</h1>
					<p className="text-muted-foreground text-sm">
						Donasi yang kamu catat, beserta statusnya. Uang donasi dicatat
						terpisah dari kas RT.
					</p>
				</div>
			</div>
			<DonasiSaya />
		</div>
	);
}
