import { redirect } from "next/navigation";
import { KeluargaForm } from "@/components/forms/keluarga-form";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { auth } from "@/lib/auth";
import { scopeDraft } from "@/lib/auth/scope-draft";
import { getEffectiveAiSettings } from "@/lib/settings";

export default async function KeluargaBaruPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	const ai = await getEffectiveAiSettings(session.user.email);
	const aiEnabled = ai.source !== "none";

	return (
		<div className="space-y-6">
			<div className="space-y-3">
				<TombolKembali href="/keluarga" label="Kembali ke Daftar KK" />
				<div>
					<h1 className="font-semibold text-2xl">Tambah KK</h1>
					<p className="text-muted-foreground text-sm">
						Isi data keluarga dan anggotanya. Tersimpan sebagai draft dulu.
					</p>
				</div>
			</div>
			{/* scopeDraft: draft KK memuat NIK/KK — kuncinya harus dipisah per
			    akun, kalau tidak pengurus berikutnya di perangkat yang sama
			    melihat draft PII pengurus sebelumnya. Dihitung di server supaya
			    sudah tersedia pada render pertama (state klien async → kunci
			    akan berganti di tengah pengisian). */}
			<KeluargaForm
				aiEnabled={aiEnabled}
				draftScope={scopeDraft(session.user.email)}
			/>
		</div>
	);
}
