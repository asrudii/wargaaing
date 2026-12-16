import { redirect } from "next/navigation";
import { TombolDonasi } from "@/components/donasi/tombol-donasi";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import { BrandingForm } from "@/components/settings/branding-form";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { bolehFiturWarga, isPengurus } from "@/lib/auth/roles";

export default async function SettingsPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	const superadmin = session.user.role === "superadmin";
	// `rw` (Ketua RW) ikut dihitung pengurus untuk keperluan donasi walau
	// sengaja bukan anggota `PENGURUS` — dia tetap pengurus di mata warga.
	const pengurus = isPengurus(session.user.role) || session.user.role === "rw";
	// Form AI menyimpan setelan per-akun DI DALAM RT sesi. `rw` tak punya
	// `id_rt` sama sekali, jadi formnya bukan "ditolak" — memang tak bisa
	// disimpan (rutenya melempar tanpa RT). Tapi kartu "Tentang aplikasi" dan
	// tombol dukungan TIDAK butuh RT, jadi halaman ini tetap boleh dibuka
	// (Udi 2026-09-28: "rw ngga ada akses ke /pengaturan?").
	//
	// Dulu seluruh halaman digerbang `bolehFiturWarga`, yang menolak `rw`
	// mentah-mentah — sehingga Ketua RW tak bisa melihat info aplikasi sama sekali.
	const bisaAturAi = bolehFiturWarga(session.user.role);

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-2xl font-semibold">Pengaturan</h1>
				<p className="text-sm text-muted-foreground">
					{bisaAturAi
						? "Provider AI untuk fitur isi otomatis dari foto Kartu Keluarga."
						: "Informasi aplikasi dan dukungan pengembang."}
				</p>
			</div>

			{/* Every user can set their own provider. */}
			{bisaAturAi ? <AiSettingsForm scope="user" /> : null}

			{/* Superadmin also controls the org-wide default + branding. */}
			{superadmin ? <AiSettingsForm scope="default" /> : null}
			{superadmin ? <BrandingForm /> : null}

			{/* Tentang aplikasi. Tombol donasi di dalamnya disembunyikan untuk
			    pengurus — Udi 2026-09-28. */}
			<Card>
				<CardHeader>
					<CardTitle>Tentang aplikasi</CardTitle>
					<CardDescription>
						Wargaaing adalah aplikasi sumber terbuka. Datanya tersimpan di
						Google Sheets milik RT/RW masing-masing, bukan di server kami.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					<p className="text-sm text-muted-foreground">
						Aplikasi ini gratis dipakai. Kalau bermanfaat, kamu bisa mendukung
						pengembangnya agar terus dirawat.
					</p>
					{/* Tombol donasi SELALU tampil (Udi 2026-10-21: "di tentang
					    aplikasi tambahin button saweria ya"). Ini membalik aturan
					    2026-09-28 yang menyembunyikannya untuk pengurus — sama
					    seperti yang sudah dilakukan pada footer 2026-10-19, supaya
					    tombolnya konsisten di semua tempat. */}
					<TombolDonasi pengurus={false} variasi="menu" />
				</CardContent>
			</Card>
		</div>
	);
}
