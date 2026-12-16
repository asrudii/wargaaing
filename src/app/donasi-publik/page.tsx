import type { Metadata } from "next";
import { DonasiPublik } from "@/components/donasi/donasi-publik";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";

export const metadata: Metadata = {
	title: "Donasi Warga — Dayamekar",
	description:
		"Lihat kegiatan yang sedang mengumpulkan donasi dan catat donasimu tanpa perlu punya akun.",
};

/**
 * /donasi-publik — halaman donasi untuk TAMU (belum login).
 *
 * Ini halaman PUBLIK, bukan versi terbatas dari /donasi-warga. Bedanya dengan
 * jalur warga HANYA satu: tamu tidak punya riwayat, karena riwayat menempel
 * pada akun. Donasi yang sama, status yang sama (MENUNGGU sampai pengurus
 * mencocokkan mutasi), dan bentuk data yang sama — tamu tidak boleh menerima
 * lebih sedikit keterangan daripada warga hanya karena ia tidak punya akun.
 *
 * Kenapa TIDAK menendang pengurus yang sudah login: mereka boleh membuka
 * halaman ini kalau mau, dan yang diuntungkan donasi ini adalah warga & tamu.
 * Yang perlu dijaga justru sebaliknya — warga ber-id_rt TIDAK perlu memilih RT
 * karena RT-nya sudah pasti.
 */
export default async function DonasiPublikPage({
	searchParams,
}: {
	searchParams: Promise<{ rt?: string }>;
}) {
	// `?rt=` diteruskan supaya tautan yang dibagikan pengurus
	// ("donasi RT 03: <tautan>") mendarat di RT yang benar. Kalau kosong,
	// komponen memilih sendiri saat hanya ada satu RT.
	const { rt } = await searchParams;
	return (
		<PublicShell>
			<PublicHeader
				title="Donasi"
				description="Kegiatan yang sedang mengumpulkan donasi. Kamu bisa bersumbang tanpa punya akun — cukup pilih RT-nya."
			/>
			<DonasiPublik rtAwal={rt ?? null} />
		</PublicShell>
	);
}
