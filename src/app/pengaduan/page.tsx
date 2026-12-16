import type { Metadata } from "next";
import { PengaduanForm } from "@/components/forms/pengaduan-form";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";

export const metadata: Metadata = {
	title: "Kirim Aduan — Dayamekar",
	description: "Sampaikan keluhan atau masalah lingkungan ke pengurus RT.",
	robots: { index: false, follow: false },
};

export default function PengaduanPage() {
	return (
		<PublicShell>
			<PublicHeader
				title="Kirim Aduan"
				description="Sampaikan masalah lingkungan ke pengurus RT. Tidak perlu akun — kamu dapat nomor tiket untuk memantau tindak lanjutnya."
			/>
			<PengaduanForm />
		</PublicShell>
	);
}
