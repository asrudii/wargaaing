import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MasukForm } from "@/components/registrasi/masuk-form";
import { GoogleIcon } from "@/components/shared/google-icon";
import { PublicNavbar } from "@/components/shared/public-navbar";
import { SiteFooter } from "@/components/shared/site-footer";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { auth, signIn } from "@/lib/auth";

export const metadata: Metadata = {
	title: "Masuk — Dayamekar",
	description: "Masuk ke Dayamekar untuk mengelola data warga",
	robots: { index: false, follow: false },
};

export default async function MasukPage({
	searchParams,
}: {
	searchParams: Promise<{ daftar?: string }>;
}) {
	const session = await auth();
	if (session?.user) redirect("/dashboard");
	// Akun berhasil dibuat tapi auto-masuk gagal (mis. cookie diblokir). Tanpa
	// pesan ini warga menyimpulkan pendaftarannya gagal lalu mendaftar ulang.
	const baruDaftar = (await searchParams).daftar === "ok";

	return (
		// Navbar dipasang langsung, bukan lewat PublicShell: halaman ini memusatkan
		// kartu secara vertikal, sementara PublicShell memakai <main> ber-padding
		// yang menempelkan isinya ke atas.
		<div className="flex min-h-svh flex-1 flex-col">
			<PublicNavbar signedIn={false} />

			{/* Identitas RT tidak diulang di sini: navbar sudah memuat logo, nama, dan
			    RT/RW. Blok sambutan kedua cuma menggeser kartu ke bawah lipatan di
			    layar 390px. */}
			<main className="flex flex-1 flex-col items-center justify-center px-5 py-10 md:py-14">
				{/* Jalan keluar DI ATAS kartu, bukan di dalam footer kartu: tombol
				    yang menempel di bawah kartu terbaca sebagai bagian formulir, dan
				    di layar 390px ia jatuh di bawah lipatan. */}
				<div className="w-full max-w-[400px]">
					<TombolKembali href="/" label="Kembali ke beranda" />
				</div>
				<Card className="w-full max-w-[400px] gap-0 py-0 shadow-md">
					<CardHeader className="gap-1.5 px-6 pt-7 pb-5 text-center">
						<CardTitle className="text-xl">
							{/* <h1> di dalam CardTitle: halaman ini tak punya heading lain,
							    dan tanpa ini pembaca layar kehilangan judul halaman. */}
							<h1>Masuk ke akun pengurus</h1>
						</CardTitle>
						<CardDescription>
							Khusus Ketua, Sekretaris, dan warga yang sudah punya akun.
						</CardDescription>
					</CardHeader>

					<CardContent className="px-6 pb-6">
						{baruDaftar ? (
							<p
								role="status"
								className="mb-4 rounded-lg bg-primary/10 px-3 py-2 text-primary text-sm"
							>
								Akunmu sudah dibuat. Masuk dengan username atau email tadi.
							</p>
						) : null}

						<MasukForm />

						{/* Google DI BAWAH form: yang datang ke /masuk umumnya sudah
						    punya akun dan lebih cepat pakai kata sandi. Di /daftar
						    urutannya dibalik (Google di atas) karena di sana
						    kebanyakan orang belum punya akun. Asimetri ini
						    disengaja — jangan diseragamkan tanpa alasan. */}
						<div className="my-5 flex items-center gap-3">
							<Separator className="flex-1" />
							<span className="shrink-0 text-muted-foreground text-sm">
								atau
							</span>
							<Separator className="flex-1" />
						</div>

						<form
							action={async () => {
								"use server";
								await signIn("google", { redirectTo: "/dashboard" });
							}}
						>
							<Button
								type="submit"
								className="h-12 w-full justify-center gap-3 text-base"
							>
								{/* Cakram putih: panduan merek Google mewajibkan logo G
								    empat-warna berada di atas bidang putih, bukan langsung
								    di atas warna primary. */}
								<span className="grid size-6 shrink-0 place-items-center rounded-full bg-white">
									<GoogleIcon className="size-4" />
								</span>
								Masuk dengan Google
							</Button>
						</form>

						<p className="mt-3 text-center text-muted-foreground text-xs">
							Kami hanya membaca nama dan email dari akun Google.
						</p>

						<p className="mt-3 text-center text-muted-foreground text-sm">
							Belum punya akun?{" "}
							<Link
								href="/daftar"
								className="font-medium text-primary underline underline-offset-4"
							>
								Daftar dengan username
							</Link>
						</p>

						<div className="my-5 flex items-center gap-3">
							<Separator className="flex-1" />
							<span className="shrink-0 text-muted-foreground text-sm">
								Warga baru?
							</span>
							<Separator className="flex-1" />
						</div>

						{/* Tombol, bukan tautan dalam kalimat: ini jalur yang dipakai
						    paling banyak orang, dan tautan sebaris cuma setinggi 20px —
						    di bawah target sentuh 44px. */}
						<Button
							asChild
							variant="outline"
							className="h-12 w-full justify-center gap-2 text-base"
						>
							<Link href="/daftar-kk">
								<UserPlus className="size-4" /> Isi data keluarga
							</Link>
						</Button>

						<p className="mt-2.5 text-center text-muted-foreground text-sm">
							Sudah kirim data?{" "}
							<Link
								href="/cek-kk"
								className="font-medium text-primary underline underline-offset-4"
							>
								Cek status verifikasi
							</Link>
							.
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
