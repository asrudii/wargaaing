import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DaftarForm } from "@/components/registrasi/daftar-form";
import { PublicNavbar } from "@/components/shared/public-navbar";
import { SiteFooter } from "@/components/shared/site-footer";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { auth } from "@/lib/auth";

export const metadata: Metadata = {
	title: "Daftar akun — Dayamekar",
	description: "Buat akun Dayamekar dengan username, email, dan kata sandi",
	robots: { index: false, follow: false },
};

/**
 * Daftar akun lokal: nama, username, email, kata sandi.
 *
 * Halaman TERPISAH dari /masuk, bukan tab di dalamnya: pemisahan ini yang
 * membuat URL `/daftar` bisa dibagikan pengurus ke warga. Kalau digabung jadi
 * satu kartu dua mode, tautan yang dibagikan selalu mendarat di mode masuk.
 */
export default async function DaftarPage() {
	const session = await auth();
	if (session?.user) redirect("/dashboard");

	return (
		<div className="flex min-h-svh flex-1 flex-col">
			<PublicNavbar signedIn={false} />

			<main className="flex flex-1 flex-col items-center justify-center px-5 py-10 md:py-14">
				<div className="w-full max-w-[400px]">
					<TombolKembali href="/masuk" label="Sudah punya akun? Masuk" />
				</div>

				<Card className="w-full max-w-[400px] gap-0 py-0 shadow-md">
					<CardHeader className="gap-1.5 px-6 pt-7 pb-5 text-center">
						<CardTitle className="text-xl">
							<h1>Buat akun warga</h1>
						</CardTitle>
						<CardDescription>
							Isi nama, username, email, dan kata sandi. Setelah daftar,
							pengurus RT memeriksa datamu sebelum akun aktif.
						</CardDescription>
					</CardHeader>

					<CardContent className="px-6 pb-6">
						<DaftarForm />

						<p className="mt-4 text-center text-muted-foreground text-sm">
							Sudah punya akun?{" "}
							<Link
								href="/masuk"
								className="font-medium text-primary underline underline-offset-4"
							>
								Masuk
							</Link>
						</p>
					</CardContent>
				</Card>
			</main>

			{/* Kaki halaman yang SAMA dengan halaman publik & aplikasi (SiteFooter).
			    Halaman ini sengaja tidak memakai PublicShell (kartunya dipusatkan vertikal),
			    jadi footer-nya dipasang manual — Udi 2026-10-19: "coba cek halaman auth kok
			    ngga ada footer nya". Muncul di semua lebar layar: di sini tidak ada
			    bottom-bar seperti di aplikasi. */}
			{/* `pengurus={false}`: halaman ini menendang pengguna yang sudah masuk ke
			    /dashboard, jadi yang melihat selalu tamu/warga — dan merekalah yang
			    diuntungkan tombol donasi (aturan 2026-09-28). */}
			<SiteFooter />
		</div>
	);
}
