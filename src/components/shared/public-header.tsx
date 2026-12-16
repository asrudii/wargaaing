import type { ReactNode } from "react";
import { TombolKembali } from "@/components/shared/tombol-kembali";

/**
 * Judul halaman publik, dengan tautan kembali ke beranda di atasnya.
 *
 * Tautan ini sengaja ada walau navbar punya logo yang menautkan ke beranda:
 * logo tanpa tulisan terbaca sebagai hiasan, dan di bawah lg navbar tidak
 * memuat tautan layanan — jadi tanpa baris ini pengunjung yang mendarat dari
 * URL yang dibagikan tidak punya jalan keluar yang jelas. Tinggi 44px supaya
 * enak ditekan di HP.
 */
export function PublicHeader({
	title,
	description,
	homeHref = "/",
	homeLabel = "Kembali ke beranda",
	homeLabelShort = "Beranda",
}: {
	title: ReactNode;
	description: string;
	/** Yang sudah masuk dikembalikan ke aplikasi, bukan ke halaman depan. */
	homeHref?: string;
	homeLabel?: string;
	homeLabelShort?: string;
}) {
	return (
		<header className="mb-8 border-b pb-6 md:mb-10 md:pb-7">
			<TombolKembali
				href={homeHref}
				label={homeLabel}
				labelPendek={homeLabelShort}
				className="mb-3"
			/>
			<h1 className="font-semibold text-2xl md:text-3xl">{title}</h1>
			<p className="mt-1 text-muted-foreground text-sm md:mt-2 md:text-base">
				{description}
			</p>
		</header>
	);
}
