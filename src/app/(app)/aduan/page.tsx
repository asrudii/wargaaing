
import { redirect } from "next/navigation";
import { PengaduanDirectory } from "@/components/pengaduan/pengaduan-directory";
import { Kosong } from "@/components/shared/state";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";

export default async function PengaduanAdminPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard (lihat keluarga/page.tsx).
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return (
			<Kosong
				ikon="aduan"
				judul="Hanya pengurus yang dapat melihat aduan warga."
				petunjuk="Aduan warga hanya bisa dibaca pengurus RT."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Aduan Warga</h1>
				<p className="text-muted-foreground text-sm">
					Aduan tidak tampil publik. Nama dan nomor HP pelapor hanya terlihat
					oleh pengurus.
				</p>
			</div>
			<PengaduanDirectory />
		</div>
	);
}
