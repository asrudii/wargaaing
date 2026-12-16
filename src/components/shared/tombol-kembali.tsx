import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Tombol "Kembali" — satu-satunya bentuk yang dipakai di aplikasi.
 *
 * Sebelum ini ada EMPAT bentuk berbeda untuk hal yang sama: `Button ghost sm`
 * dengan ikon, `Button ghost` dengan glyph teks `←`, tautan telanjang di footer
 * kartu, dan tautan ber-class sendiri di PublicHeader. Glyph `←` juga dirender
 * berbeda-beda tergantung font, jadi lebarnya ikut bergeser.
 *
 * Dua aturan yang dikunci di sini:
 *
 * 1. SELALU di atas konten, sebelum judul halaman. Tombol kembali di bawah
 *    halaman memaksa pengguna menggulir untuk keluar — dan di halaman panjang
 *    (detail KK, detail warga) itu praktis satu-satunya jalan keluar.
 * 2. Tinggi 44px (`h-11`), bukan 32px (`size="sm"`). `-ml-3 px-3` membuat
 *    teksnya tetap rata dengan tepi kiri judul meski tombolnya lebih tinggi.
 *
 * Sengaja tanpa hook: dipakai di server component (halaman) maupun client
 * component (detail view) tanpa pembungkus tambahan.
 */
export function TombolKembali({
	href,
	label = "Kembali",
	labelPendek,
	className,
}: {
	href: string;
	label?: string;
	/** Label pengganti di layar <640px, kalau label penuh terlalu panjang. */
	labelPendek?: string;
	className?: string;
}) {
	return (
		<Link
			href={href}
			className={cn(
				"-ml-3 inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-muted-foreground text-sm transition-colors hover:bg-accent hover:text-foreground",
				className,
			)}
		>
			<ArrowLeft className="size-4" />
			{labelPendek ? (
				<>
					<span className="hidden sm:inline">{label}</span>
					<span className="sm:hidden">{labelPendek}</span>
				</>
			) : (
				label
			)}
		</Link>
	);
}
