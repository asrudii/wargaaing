import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KlaimForm } from "@/components/registrasi/klaim-form";
import { PublicNavbar } from "@/components/shared/public-navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { getRawByEmail } from "@/lib/sheets/users";

export const metadata: Metadata = {
	title: "Lengkapi data — Dayamekar",
	description: "Pilih RT dan isi nama sebelum masuk ke dashboard.",
	robots: { index: false, follow: false },
};

/**
 * Gerbang wajib sebelum dashboard: pilih RT + isi nama.
 *
 * Sebelum ini form klaim hidup DI DALAM dashboard (di dalam kartu status), jadi
 * urutannya terbalik: orang masuk dulu ke aplikasi, baru ditanya siapa dirinya.
 * Akibatnya dashboard penuh terbuka untuk akun yang bahkan belum punya RT —
 * dan warga yang salah login melihat layar yang tampak bisa dipakai.
 *
 * Halaman ini sengaja di LUAR grup `(app)`: di dalamnya layout memasang sidebar
 * dan gerbang yang sama, jadi redirect-nya akan berputar pada dirinya sendiri.
 * Tanpa sidebar juga benar secara alur — belum ada apa pun untuk dinavigasi
 * sebelum identitasnya ada.
 */
export default async function LengkapiPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	const u = await getRawByEmail(session.user.email);
	// Dipakai `u` baris Sheets, bukan token sesi: `idRt`/`namaKlaim` hidup di
	// baris itu, dan token tidak membawa `namaKlaim` sama sekali.
	//
	// Hanya status non-`pending` yang ditolak dari sini. Akun pending SELALU
	// boleh membuka halaman ini, termasuk saat datanya sudah lengkap — itu jalur
	// "Perbaiki data" di kartu status, dan menolaknya di situ membuat tautan itu
	// memutar balik ke dashboard (loop).
	if (u && u.status !== "pending") redirect("/dashboard");

	return (
		<div className="flex min-h-svh flex-1 flex-col">
			<PublicNavbar signedIn />
			<main className="flex flex-1 flex-col items-center px-5 py-10 md:py-14">
				<Card className="w-full max-w-[440px]">
					<CardHeader className="text-center">
						<CardTitle>
							<h1 className="text-xl">Satu langkah lagi</h1>
						</CardTitle>
						<p className="text-muted-foreground text-sm">
							Pilih RT kamu dan isi nama, supaya Ketua RT bisa memastikan kamu
							memang warga di sana. Setelah itu kamu bisa memantau status
							pendaftaran dari dashboard.
						</p>
					</CardHeader>
					<CardContent>
						<KlaimForm />
					</CardContent>
				</Card>
			</main>
		</div>
	);
}
