import { FileText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicNavbar } from "@/components/shared/public-navbar";
import { SiteFooter } from "@/components/shared/site-footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { rtConfig } from "@/lib/config";
import { LAYANAN_PUBLIK } from "@/lib/layanan";

export const metadata = {
	title: "Dayamekar — Layanan Wargi Daya Mekar",
	description:
		"Aplikasi layanan warga Daya Mekar. Daftar data keluarga, cek status verifikasi, dan akses layanan dari HP.",
};

export default async function LandingPage() {
	const session = await auth();
	// Belt to middleware's braces: middleware already redirects signed-in users
	// at the edge (from the cookie alone, so no blank wait). This catches the
	// case where the cookie is stale/invalid but a session still resolves.
	if (session?.user?.status === "aktif") redirect("/dashboard");
	const alamat = [rtConfig.kelurahan_desa, rtConfig.kecamatan]
		.filter(Boolean)
		.join(", ");

	return (
		<div className="flex flex-1 flex-col">
			{/* Navbar penuh selebar layar; tombol akun cuma di sini, karena kartu
			    layanan yang mengarah ke /masuk tampak seperti fitur padahal
			    ujungnya tembok login. */}
			<PublicNavbar signedIn={Boolean(session?.user)} />

			{/* Padding di <main>, batas lebar di dalam — sama seperti PublicShell dan
			    AppShell, jadi kolom isinya 1024px di semua halaman. */}
			<main className="flex flex-1 flex-col px-5 pb-8 md:px-8 md:pb-10">
				<div className="mx-auto flex w-full flex-1 flex-col md:max-w-none">
					{/* Hero */}
					<section className="flex flex-col items-center pt-10 pb-10 text-center md:pt-16 md:pb-14">
						<h1 className="font-bold text-3xl tracking-tight md:text-5xl">
							Layanan Wargi Daya Mekar
						</h1>
						<p className="mt-1 font-medium text-muted-foreground text-sm md:mt-2 md:text-base">
							{alamat || "Layanan Wargi Daya Mekar"}
						</p>
						<p className="mt-4 max-w-md text-muted-foreground text-sm leading-relaxed md:max-w-xl md:text-base">
							Semua layanan di bawah bisa dipakai tanpa akun. Daftarkan data
							keluarga, kirim aduan, atau unduh formulir langsung dari HP.
						</p>
						<Button
							asChild
							className="mt-6 h-11 px-6 md:h-12 md:px-8 md:text-base"
						>
							<Link href="/daftar-kk">
								<FileText className="size-4 md:size-5" /> Daftar Data Keluarga
							</Link>
						</Button>
					</section>

					{/* Layanan warga */}
					<section>
						<h2 className="mb-3 font-medium text-muted-foreground text-sm md:mb-4 md:text-center md:text-base">
							Layanan
						</h2>
						{/* Satu kolom di HP (kartu tap-able penuh lebar), tiga di desktop —
					    kartu jadi tegak supaya enam layanan masuk dua baris tanpa
					    baris teks selebar layar yang capek dibaca. */}
						<div className="grid gap-3 md:grid-cols-3 md:gap-5">
							{LAYANAN_PUBLIK.map((it) => (
								<Link
									key={it.href}
									href={it.href}
									className="group md:block md:h-full"
								>
									<Card className="flex h-full flex-row items-center gap-4 py-0 transition-all group-active:scale-[0.99] group-hover:border-primary/40 group-hover:shadow-md md:items-stretch">
										<div className="flex w-full items-center gap-4 p-4 md:flex-col md:items-start md:gap-3 md:p-5">
											<span
												className={`grid size-11 shrink-0 place-items-center rounded-xl md:size-12 ${it.tone}`}
											>
												<it.icon className="size-[22px] md:size-6" />
											</span>
											<span className="min-w-0">
												<span className="block font-medium text-sm md:text-base">
													{it.label}
												</span>
												<span className="block text-muted-foreground text-xs md:mt-1 md:text-sm md:leading-relaxed">
													{it.desc}
												</span>
											</span>
										</div>
									</Card>
								</Link>
							))}
						</div>
					</section>
				</div>
			</main>
			{/* Kaki halaman yang SAMA dengan halaman publik & aplikasi (SiteFooter) —
			    Udi 2026-10-19: "kok footer nya ngga konsisten, semua pakai footer yang
			    sama aja". Ditaruh di luar <main> supaya garis dan padding-nya selebar
			    layar, persis seperti di PublicShell. */}
			<SiteFooter />
		</div>
	);
}
