import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KeluargaDirectory } from "@/components/keluarga/keluarga-directory";
import { Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

export default async function KeluargaPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard. Pesan "hanya pengurus"
	// menyesatkan di sini: perannya memang pengurus, yang kurang cuma status.
	if (session.user.status !== "aktif") redirect("/dashboard");
	// Pengurus RW ikut: KK lintas RT di wilayahnya, disaring server-side.
	if (!bolehLihatDataWarga(session.user.role, session.user.status)) {
		return (
			<Kosong
				ikon="warga"
				judul="Hanya pengurus yang dapat melihat daftar KK."
				petunjuk="Minta pengurus RT menautkan akunmu kalau kamu perlu akses ini."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="font-semibold text-2xl">Daftar KK</h1>
					<p className="text-muted-foreground text-sm">
						Semua kartu keluarga. Tab "Perlu Verifikasi" untuk meninjau KK baru.
					</p>
				</div>
				<Button asChild size="sm">
					<Link href="/keluarga/baru">
						<Plus className="size-4" /> Tambah KK
					</Link>
				</Button>
			</div>
			<KeluargaDirectory />
		</div>
	);
}
