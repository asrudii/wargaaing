import Link from "next/link";
import { redirect } from "next/navigation";
import { UsersManager } from "@/components/settings/users-manager";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { bolehLihatAkunEfektif } from "@/lib/auth/roles";

/**
 * Manajemen Akun (§5.2, PRD Role RW §5).
 *
 * Dulu halaman ini khusus superadmin. Sekarang Ketua/Sekretaris RT juga boleh
 * membukanya — tapi isinya berbeda: pengurus RT hanya MELIHAT akun RT-nya dan
 * diarahkan ke `/pendaftar` untuk memutuskan pendaftar. Keputusan approve tetap
 * satu pintu di sana (`RegistrasiQueue`), supaya tidak ada dua sumber kebenaran.
 *
 * Pengurus RW juga masuk, dengan mode LIHAT SAJA: cakupannya akun RT di
 * wilayahnya, dan kewenangan mutasinya nol. Guard lihat dipisah dari guard
 * kelola dengan sengaja — lihat `roles.ts` (`bolehLihatAkunEfektif`).
 */
export default async function AkunPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard (lihat keluarga/page.tsx).
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!bolehLihatAkunEfektif(session.user.role, session.user.status)) {
		redirect("/dashboard");
	}

	const superadmin = session.user.role === "superadmin";
	const lihatSaja = session.user.role === "rw";

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Manajemen Akun</h1>
				<p className="text-muted-foreground text-sm">
					{superadmin
						? "Kelola semua akun: setujui pendaftar, atur peran, dan pindahkan akun antar-RT."
						: lihatSaja
							? "Daftar akun RT di wilayah RW kamu. Halaman ini hanya untuk melihat — persetujuan dan perubahan akun tetap di pengurus RT masing-masing."
							: "Daftar akun RT kamu. Untuk menyetujui atau menolak pendaftar baru, buka halaman Pendaftar Warga."}
				</p>
			</div>

			{superadmin || lihatSaja ? null : (
				<Button asChild variant="outline">
					<Link href="/pendaftar">Tinjau pendaftar baru</Link>
				</Button>
			)}

			<UsersManager
				superadmin={superadmin}
				role={session.user.role}
				lihatSaja={lihatSaja}
				idRtAktor={session.user.idRt ?? null}
			/>
		</div>
	);
}
