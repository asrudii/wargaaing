import { redirect } from "next/navigation";
import { GantiSandiForm } from "@/components/profil/ganti-sandi-form";
import { ProfilCard } from "@/components/profil/profil-card";
import { auth } from "@/lib/auth";
import { env, rtConfig } from "@/lib/config";
import { getRawFresh } from "@/lib/sheets/users";
import { wilayahSesi } from "@/lib/tenant/wilayah-sesi";

export const metadata = { title: "Profil — Dayamekar" };

/**
 * Isi: identitas (kiri) + ganti sandi (kanan) di desktop; satu kolom di HP.
 *
 * Halaman ini kini HANYA berisi hal yang memang khas profil. Dua tombol
 * navigasi yang dulu ada di sini sudah dipindah keluar:
 *
 *  - "Kembali ke Dashboard" (2026-10-21) — sidebar dan bottom-nav sudah
 *    memuat jalan pulang; tombolnya cuma mengulang navigasi di dalam konten.
 *  - "Keluar" (2026-10-21) — tetap tersedia di dropdown avatar kanan atas
 *    (`UserMenu`), tempat aksi sesi memang lazim berada. Catatan 2026-09-28
 *    ("tombol keluar di paling bawah, berwarna merah") karena itu tidak lagi
 *    berlaku: tombolnya tidak ada di halaman ini sama sekali.
 */
export default async function ProfilPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	// Sama seperti dashboard: RT aktif superadmin ada di cookie, bukan di sesi.
	const wilayah = await wilayahSesi(session.user, rtConfig);

	// Akun bootstrap tidak punya baris `users` (sandinya hash di env), jadi
	// ganti sandi dari sini mustahil — formnya disembunyikan, bukan dibiarkan
	// gagal dengan pesan yang membingungkan.
	const bootstrap = session.user.email === env.bootstrapEmail();
	// Akun Google-only tidak punya hash. Dibaca SEGAR: baris ini juga ditulis
	// jalur /lengkapi, dan cache 60 detik membuat form muncul/hilang terlambat.
	const punyaSandi = bootstrap
		? false
		: Boolean((await getRawFresh(session.user.email))?.kata_sandi_hash);

	return (
		<div className="space-y-6">
			{/* Tanpa `TombolKembali`: sidebar dan bottom-nav sudah memuat jalan
			    pulang, jadi tombol "Kembali ke Dashboard" hanya mengulang navigasi
			    di dalam area konten (Udi 2026-10-21: "tombol back to dashboard nya
			    ilangin aja"). Komponennya tetap dipakai halaman lain.

			    Tanpa `max-w-*`: isinya mengikuti lebar shell. Udi 2026-10-21:
			    "halaman profile full width juga dong".

			    Padding vertikal `py-2`: `main` di AppShell sudah memberi p-4/p-6,
			    tapi tepi atas dan bawah konten jadi terasa mepet karena kartu
			    profil kini menyentuh kedua sisi kolom. Sedikit ruang napas di
			    sumbu Y membuat tepinya tidak menempel ke header/footer. */}
			<div className="grid gap-6 py-2 md:grid-cols-5 md:items-start">
				<div className="md:col-span-2">
					<ProfilCard
						name={session.user.name ?? session.user.email}
						email={session.user.email}
						role={session.user.role}
						status={session.user.status}
						idKeluargaTerkait={session.user.idKeluargaTerkait}
						wilayah={wilayah}
					/>
				</div>

				{/* Kolom kanan dibungkus `space-y-6` walau kini hanya berisi satu
				    kartu: kalau nanti ada kartu lain (mis. preferensi notifikasi),
				    jaraknya sudah benar tanpa mengubah grid. */}
				<div className="space-y-6 md:col-span-3">
					<GantiSandiForm bisaGanti={punyaSandi} />
				</div>
			</div>
		</div>
	);
}
