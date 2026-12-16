import { Download } from "lucide-react";
import { redirect } from "next/navigation";
import { Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { WargaTable } from "@/components/warga/warga-table";
import { auth } from "@/lib/auth";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

export default async function WargaPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard (lihat keluarga/page.tsx).
	if (session.user.status !== "aktif") redirect("/dashboard");
	// Pengurus RW ikut: ia mengawasi register warga lintas RT di wilayahnya
	// (Udi 2026-09-23). Cakupannya disaring server-side di route, bukan di sini.
	if (!bolehLihatDataWarga(session.user.role, session.user.status)) {
		return (
			<Kosong
				ikon="warga"
				judul="Hanya pengurus yang dapat melihat direktori warga."
				petunjuk="Minta pengurus RT menautkan akunmu kalau kamu perlu akses ini."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold">Direktori Warga</h1>
					<p className="text-muted-foreground text-sm">
						Cari dan telusuri data warga RT.
					</p>
				</div>
				<Button asChild size="sm" variant="outline">
					<a href="/api/v1/export?format=xlsx">
						<Download className="size-4" /> Ekspor
					</a>
				</Button>
			</div>
			<WargaTable />
		</div>
	);
}
