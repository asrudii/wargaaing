import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IkonNav } from "@/components/shell/ikon-nav";
import { menuSurat } from "@/components/shell/nav-items";
import { Card, CardContent } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { bolehFiturWarga, pengurusEfektif } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Surat — Dayamekar" };

/**
 * Halaman hub urusan surat. Satu tab di bottom bar membuka halaman ini, lalu
 * warga/pengurus memilih tujuannya — supaya bar tidak dipenuhi tab surat.
 */
export default async function SuratHubPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard. Tanpa ini isinya
	// hanya kartu "Unduh Formulir", yang mengesankan akun sudah bisa dipakai.
	if (session.user.status !== "aktif") redirect("/dashboard");
	// `rw` BOLEH membuka hub surat: ia pengawas wilayah dan PRD Role RW
	// baris 167/214 menaruh `surat` di antara modul yang wajib `rw`-aware
	// (disaring ke wilayahnya). Sebelumnya `bolehFiturWarga` menolaknya —
	// predikat itu memang sengaja mengecualikan `rw` untuk fitur PER-RT
	// (ajukan surat), jadi ia tidak boleh dipakai sebagai gerbang halaman.
	// Yang tetap dilarang untuk `rw`: mengajukan surat sendiri.
	if (session.user.role !== "rw" && !bolehFiturWarga(session.user.role)) {
		redirect("/dashboard");
	}

	return (
		<div className="space-y-5">
			<div>
				<h1 className="font-semibold text-2xl">Surat</h1>
				<p className="text-muted-foreground text-sm">
					{/* rw bukan pengurus RT: hub-nya hanya antrean + formulir,
					    tanpa "Ajukan Surat" (itu fitur warga per-RT). */}
					{session.user.role === "rw"
						? "Antrean permohonan surat di wilayah RW ini."
						: "Semua urusan surat pengantar RT."}
				</p>
			</div>

			<ul className="space-y-3">
				{menuSurat(
					pengurusEfektif(session.user.role, session.user.status),
					session.user.role === "rw",
				).map(
					(m) => (
						<li key={m.href}>
							<Link href={m.href} className="block active:scale-[0.99]">
								<Card className="transition-colors hover:bg-accent/40">
									<CardContent className="flex items-center gap-3 p-4">
										<span
											className={cn(
												"grid size-11 shrink-0 place-items-center rounded-xl",
												m.tone,
											)}
										>
											<IkonNav nama={m.icon} className="size-5" />
										</span>
										<div className="min-w-0">
											<p className="font-medium">{m.label}</p>
											<p className="text-muted-foreground text-sm">{m.desc}</p>
										</div>
									</CardContent>
								</Card>
							</Link>
						</li>
					),
				)}
			</ul>
		</div>
	);
}
