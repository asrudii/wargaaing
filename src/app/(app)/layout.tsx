import { redirect } from "next/navigation";
import { signOutAction } from "@/app/(app)/actions";
import { SiteFooter } from "@/components/shared/site-footer";
import { AppShell } from "@/components/shell/app-shell";
import { KunciHalaman } from "@/components/shell/kunci-halaman";
import { KunciKasRw } from "@/components/shell/kunci-kas-rw";
import { KunciSuratSaya } from "@/components/shell/kunci-surat-saya";
import { auth } from "@/lib/auth";
import { perluLengkapiDataUntuk } from "@/lib/auth/gate";
import {
	bolehApproveEfektif,
	bolehKelolaAkunEfektif,
	bolehLihatKasRw,
	bolehSuratSaya,
	pengurusEfektif,
} from "@/lib/auth/roles";
import { getRawByEmailFresh } from "@/lib/sheets/users";
import { findTenant } from "@/lib/tenant/registry";

export default async function AppLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	// Gerbang identitas: RT + nama wajib SEBELUM dashboard. Dibaca dari baris
	// Sheets, bukan token sesi — token tidak membawa `nama_klaim`.
	//
	// Taruh di sini, bukan di tiap halaman: ada 15 halaman di grup ini dan
	// satu yang terlewat sudah cukup membocorkan dashboard ke akun tanpa RT.
	//
	// FRESH (cache dilewati) — bukan `getRawByEmail`. Cache 60 s hidup per
	// instance serverless, jadi snapshot lama di instance lain akan memantulkan
	// warga yang baru berhasil mengirim klaim kembali ke /lengkapi (bug 20 Sep).
	if (
		await perluLengkapiDataUntuk(() => getRawByEmailFresh(session.user.email))
	) {
		redirect("/lengkapi");
	}

	const { role, status } = session.user;
	const idRt = session.user.idRt;
	const tenant = idRt ? await findTenant(idRt) : null;
	// Dihitung sekali: `pengurus` dipakai shell DAN footer, dan footer harus tahu
	// hal yang sama (pengurus & RW tidak ditawari donasi — aturan 2026-09-28).
	const pengurus = pengurusEfektif(role, status);
	const rw = role === "rw" && status === "aktif";

	return (
		<AppShell
			name={session.user.name ?? session.user.email}
			role={role}
			// Kewenangan pengurus hanya hidup untuk akun yang sudah disetujui
			// (status efektif) — akun pending tetap melihat shell, tapi menu
			// pengurus tidak muncul dan `KunciHalaman` memantulkan URL manual.
			pengurus={pengurus}
			superadmin={role === "superadmin"}
			bisaApprove={bolehApproveEfektif(role, status)}
			kelolaAkun={bolehKelolaAkunEfektif(role, status)}
			rw={rw}
			signOutAction={signOutAction}
			rtName={tenant?.namaRt ?? ""}
			statusAkun={status}
			footer={<SiteFooter />}
		>
			<KunciHalaman aktif={status === "aktif"} />
			{/* Pengurus & rw tidak boleh mengajukan surat sendiri. Gerbang di
			    layout, bukan di halamannya — lihat kunci-surat-saya.tsx. */}
			<KunciSuratSaya bolehSuratSaya={bolehSuratSaya(role)} />
			{/* Buku kas RW hanya untuk rw/superadmin. Pagar API tetap di route;
			    ini mencegah halaman kosong tampil untuk peran lain. */}
			<KunciKasRw bolehLihatKasRw={bolehLihatKasRw(role)} />
			{children}
		</AppShell>
	);
}
