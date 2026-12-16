import { redirect } from "next/navigation";
import { DonasiDetail } from "@/components/donasi/donasi-detail";
import { auth } from "@/lib/auth";
import {
	bolehKelolaDonasiEfektif,
	bolehKelolaDonasiRw,
} from "@/lib/auth/roles";

/**
 * /donasi/[id] — kelola satu kegiatan: verifikasi donasi masuk (§6.5).
 * Pengurus RT **atau pengurus RW** (untuk kegiatan donasi RW-nya sendiri);
 * warga memakai /donasi-warga/[id] dengan bentuk respons publik.
 *
 * ⚠️ Sebelumnya halaman ini hanya memakai `bolehKelolaDonasiEfektif` (khusus
 * RT), sehingga akun RW SELALU dipantulkan ke /donasi-warga — tombol "Kelola
 * donasi masuk" di daftar donasi RW jadi tidak membuka apa pun (laporan Udi
 * 2026-10-04: "rw tidak bisa manage donasi nya sendiri"). Akses RW dibuka di
 * sini, dan SEMUA pemisahan data tetap di API: `rwAkunSesi` mengunci baca/tulis
 * ke baris `id_rt` = `rw:<kode>` miliknya, jadi donasi RT tetap tak terlihat.
 */
export default async function DonasiDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (
		!bolehKelolaDonasiEfektif(session.user.role, session.user.status) &&
		!bolehKelolaDonasiRw(session.user.role, session.user.status)
	)
		redirect("/donasi-warga");

	const { id } = await params;
	return (
		<div className="space-y-6">
			<DonasiDetail id={id} emailSaya={session.user.email ?? ""} />
		</div>
	);
}
