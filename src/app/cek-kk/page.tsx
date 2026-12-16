import type { Metadata } from "next";
import { CekKk } from "@/components/forms/cek-kk";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";

export const metadata: Metadata = {
	title: "Cek Status KK — Dayamekar",
	description: "Cek status verifikasi Kartu Keluarga",
	robots: { index: false, follow: false },
};

export default function CekKkPage() {
	return (
		<PublicShell>
			<PublicHeader
				title="Cek Status KK"
				description="Masukkan nomor Kartu Keluarga untuk melihat status verifikasinya."
			/>
			<CekKk />
		</PublicShell>
	);
}
