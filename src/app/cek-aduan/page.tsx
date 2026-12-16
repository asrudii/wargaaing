import type { Metadata } from "next";
import { CekAduan } from "@/components/forms/cek-aduan";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";

export const metadata: Metadata = {
	title: "Cek Status Aduan — Dayamekar",
	description: "Lacak tindak lanjut aduan dengan nomor tiket.",
	robots: { index: false, follow: false },
};

export default async function CekAduanPage({
	searchParams,
}: {
	searchParams: Promise<{ tiket?: string }>;
}) {
	const { tiket } = await searchParams;
	return (
		<PublicShell>
			<PublicHeader
				title="Cek Status Aduan"
				description="Masukkan nomor tiket yang kamu terima saat mengirim aduan."
			/>
			<CekAduan initialTiket={tiket ?? ""} />
		</PublicShell>
	);
}
