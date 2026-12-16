import type { Metadata } from "next";
import { DaftarKkPublik } from "@/components/forms/daftar-kk-publik";
import { PublicHeader } from "@/components/shared/public-header";
import { PublicShell } from "@/components/shared/public-shell";
import { getEffectiveAiSettings } from "@/lib/settings";

export const metadata: Metadata = {
	title: "Daftar Kartu Keluarga — Dayamekar",
	description: "Formulir pendaftaran data Kartu Keluarga warga RT",
	robots: { index: false, follow: false },
};

export default async function DaftarKkPage() {
	// AI config is global (registry spreadsheet), not per-RT. No tenant
	// context needed — the public form checks if AI is configured and
	// shows the scan button accordingly.
	const ai = await getEffectiveAiSettings(null);
	const aiEnabled = ai.source !== "none";

	return (
		<PublicShell>
			<PublicHeader
				title="Formulir Data Keluarga"
				description="Isi data Kartu Keluarga kamu. Setelah dikirim, data akan diperiksa pengurus RT sebelum masuk ke sistem. Kamu tidak perlu membuat akun."
			/>
			<DaftarKkPublik aiEnabled={aiEnabled} />
		</PublicShell>
	);
}
