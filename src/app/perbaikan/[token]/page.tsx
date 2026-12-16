import type { Metadata } from "next";
import { PerbaikanKk } from "@/components/forms/perbaikan-kk";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";

export const metadata: Metadata = {
	title: "Perbaikan Data KK — Dayamekar",
	description: "Perbaiki data Kartu Keluarga sesuai catatan pengurus RT",
	// Tautan bertoken: jangan pernah diindeks mesin pencari.
	robots: { index: false, follow: false },
};

export default async function PerbaikanPage({
	params,
}: {
	params: Promise<{ token: string }>;
}) {
	const { token } = await params;
	return (
		<PublicShell>
			<PublicHeader
				title="Perbaikan Data KK"
				description="Perbaiki data keluarga sesuai catatan pengurus RT, lalu kirim ulang."
			/>
			<PerbaikanKk token={token} />
		</PublicShell>
	);
}
