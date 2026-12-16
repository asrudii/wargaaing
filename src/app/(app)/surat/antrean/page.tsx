
import { redirect } from "next/navigation";
import { Kosong, Peringatan } from "@/components/shared/state";
import { SuratDirectory } from "@/components/surat/surat-directory";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

/** Nomor surat hanya boleh diterbitkan Ketua & Sekretaris (dijaga juga di API). */
const BOLEH_APPROVE = ["ketua", "sekretaris", "superadmin"];

export default async function SuratAdminPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	// Akun belum disetujui → kartu status di /dashboard (lihat keluarga/page.tsx).
	if (session.user.status !== "aktif") redirect("/dashboard");
	const role = session.user.role;
	// `rw` BOLEH MELIHAT antrean surat wilayahnya (PRD Role RW baris 167/214:
	// `surat` termasuk modul yang wajib `rw`-aware, "disaring rw"). Ia bukan
	// pengurus RT (PRD §4) sehingga `pengurusEfektif` menolaknya — gerbangnya
	// `bolehLihatDataWarga` yang punya cabang khusus `rw`. `rwReadOnly` di
	// bawah mematikan tombol aksi mutasi (setujui/tolak/terbitkan nomor).
	const bolehLihat =
		role === "rw"
			? bolehLihatDataWarga(role, session.user.status)
			: pengurusEfektif(role, session.user.status);
	if (!bolehLihat) {
		return (
			<Kosong
				ikon="surat"
				judul="Hanya pengurus yang dapat melihat permohonan surat."
				petunjuk="Antrean surat hanya bisa dibaca pengurus RT."
			/>
		);
	}

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Permohonan Surat</h1>
				<p className="text-muted-foreground text-sm">
					Tinjau permohonan warga. Nomor surat baru dialokasikan saat kamu
					menyetujui, dan cetakan warga tetap butuh tanda tangan serta cap RT.
				</p>
			</div>
			{role && !BOLEH_APPROVE.includes(role) ? (
				<Peringatan>
					Kamu bisa melihat antrean, tetapi hanya Ketua dan Sekretaris yang
					dapat menyetujui atau menolak permohonan surat.
				</Peringatan>
			) : null}
			<SuratDirectory />
		</div>
	);
}
