import { redirect } from "next/navigation";
import { KasRw } from "@/components/kas/kas-rw";
import { auth } from "@/lib/auth";
import { bolehLihatKasRw } from "@/lib/auth/roles";

/**
 * /kas-rw — BUKU KAS RW SENDIRI.
 *
 * DIUBAH Udi 2026-09-28: "kas rw itu harus punya sendiri, bukan gabungan kas
 * dari RT. ganti jadi private untuk RW seperti per RT. jadi RW juga punya kas.
 * bisa nambah keluar yang tidak melibatkan RT."
 *
 * Halaman ini dulu rekap GABUNGAN (read-only). Sekarang ia buku milik RW:
 * RW mencatat uangnya sendiri di sini, dan buku itu tidak menyentuh buku RT.
 *
 * Privat seperti kas RT — hanya `rw` + `superadmin`. Warga dan pengurus RT
 * diarahkan ke buku RT-nya sendiri: buku RW bukan versi "lebih lengkap" dari
 * kas RT, scope-nya beda dan bukan hak mereka.
 *
 * Gerbang di halaman ini CUKUP (berbeda dari `/surat/saya` yang butuh gerbang
 * klien): `redirect()` di server component bekerja untuk halaman yang dirender
 * dinamis, dan halaman ini dinamis karena membaca `auth()` (cookie sesi).
 */
export default async function KasRwPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");
	if (!bolehLihatKasRw(session.user.role)) redirect("/dashboard");

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Kas RW</h1>
				<p className="text-muted-foreground text-sm">
					Buku kas RW sendiri — uang masuk dan keluar tingkat RW, terpisah dari
					kas tiap RT.
				</p>
			</div>
			<KasRw />
		</div>
	);
}
