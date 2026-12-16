import { redirect } from "next/navigation";
import { RegistrasiQueue } from "@/components/registrasi/registrasi-queue";
import { auth } from "@/lib/auth";
import { bolehApproveEfektif } from "@/lib/auth/roles";

/**
 * Antrean registrasi warga — kewenangan Ketua RT (+ Sekretaris, superadmin).
 * Dipisah dari /akun (superadmin, kelola peran pengurus): yang ini pekerjaan
 * harian Ketua, bukan administrasi sistem.
 */
export default async function RegistrasiPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (!bolehApproveEfektif(session.user.role, session.user.status))
		redirect("/dashboard");

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Pendaftar Warga</h1>
				<p className="text-muted-foreground text-sm">
					Setujui warga yang mendaftar akun. Yang disetujui bisa mengajukan
					surat pengantar sendiri; yang belum, tidak bisa apa-apa.
				</p>
			</div>
			<RegistrasiQueue />
		</div>
	);
}
