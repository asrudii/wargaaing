"use client";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

/**
 * Form ganti kata sandi di /profil.
 *
 * Dua hal yang membuatnya berbeda dari form lain di aplikasi ini:
 *
 * 1. Sukses TIDAK memaksa keluar. Sesi JWT tidak menyimpan sandi, jadi sandi
 *    baru langsung berlaku di percobaan masuk berikutnya tanpa mengganggu sesi
 *    yang sedang jalan. Memaksa login ulang cuma membuat warga mengira gagal.
 *
 * 2. Pesan galat server ditampilkan APA ADANYA. Route ini membedakan "sandi
 *    sekarang salah" dari "akun ini pakai Google" dari "akun bootstrap" — dan
 *    ketiganya butuh tindakan yang berbeda. Menggantinya jadi satu pesan umum
 *    ("gagal mengganti sandi") membuat yang berhak dibiarkan buntu.
 */
export function GantiSandiForm({ bisaGanti }: { bisaGanti: boolean }) {
	const [sandiLama, setSandiLama] = useState("");
	const [sandiBaru, setSandiBaru] = useState("");
	const [ulangi, setUlangi] = useState("");
	const [galat, setGalat] = useState("");
	const [sukses, setSukses] = useState(false);
	const [proses, setProses] = useState(false);

	if (!bisaGanti) {
		return (
			<Card className="gap-0 py-6">
				<CardHeader className="px-6 pb-0">
					<CardTitle className="flex items-center gap-2 text-base">
						<KeyRound className="size-4" /> Kata Sandi
					</CardTitle>
					<CardDescription>
						Akun ini masuk lewat Google, jadi tidak punya kata sandi. Tetap
						gunakan tombol Google saat masuk.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}

	async function kirim(e: React.FormEvent) {
		e.preventDefault();
		setGalat("");
		setSukses(false);

		if (sandiBaru !== ulangi) {
			setGalat("Ulangi kata sandi baru tidak sama.");
			return;
		}

		setProses(true);
		try {
			const res = await fetch("/api/v1/akun/sandi", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sandiLama, sandiBaru }),
			});
			const json = await res.json().catch(() => null);
			if (!res.ok) {
				const issues = json?.error?.issues;
				setGalat(
					issues?.[0]?.message ??
						json?.error?.message ??
						"Gagal mengganti kata sandi.",
				);
				return;
			}
			setSukses(true);
			setSandiLama("");
			setSandiBaru("");
			setUlangi("");
		} catch {
			setGalat("Tidak bisa menghubungi server. Coba lagi.");
		} finally {
			setProses(false);
		}
	}

	return (
		// Padding vertikal ditulis EKSPLISIT. `Card` bawaan sebenarnya sudah
		// `py-6`, tapi `gap-6` bawaan membuat jarak header↔isi ikut membesar dan
		// header tampak menempel ke tepi atas kartu. Menuliskannya di sini juga
		// membuat padding tidak bergantung pada kelas bawaan yang bisa berubah.
		<Card className="gap-4 py-6">
			<CardHeader className="px-6">
				<CardTitle className="flex items-center gap-2 text-base">
					<KeyRound className="size-4" /> Ganti Kata Sandi
				</CardTitle>
				<CardDescription>
					Minimal 5 karakter. Tidak ada syarat huruf besar atau angka.
				</CardDescription>
			</CardHeader>
			<CardContent className="px-6">
				<form onSubmit={kirim} className="space-y-4">
					{/* Sandi sekarang berdiri sendiri (ia yang membuktikan identitas),
					    lalu dua sandi baru berdampingan di desktop supaya mudah
					    dibandingkan saat mengetik. Di HP tetap menumpuk. */}
					<div className="space-y-1.5">
						<label htmlFor="sandiLama" className="font-medium text-sm">
							Kata sandi sekarang
						</label>
						<PasswordInput
							id="sandiLama"
							value={sandiLama}
							onChange={(e) => setSandiLama(e.target.value)}
							autoComplete="current-password"
							required
						/>
					</div>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<label htmlFor="sandiBaru" className="font-medium text-sm">
								Kata sandi baru
							</label>
							<PasswordInput
								id="sandiBaru"
								value={sandiBaru}
								onChange={(e) => setSandiBaru(e.target.value)}
								autoComplete="new-password"
								required
							/>
						</div>
						<div className="space-y-1.5">
							<label htmlFor="ulangiSandi" className="font-medium text-sm">
								Ulangi kata sandi baru
							</label>
							<PasswordInput
								id="ulangiSandi"
								value={ulangi}
								onChange={(e) => setUlangi(e.target.value)}
								autoComplete="new-password"
								required
							/>
						</div>
					</div>

					{galat ? (
						<p className="text-destructive text-sm" role="alert">
							{galat}
						</p>
					) : null}
					{sukses ? (
						<p className="text-sm text-emerald-600 dark:text-emerald-400">
							Kata sandi berhasil diganti. Pakai sandi baru saat masuk
							berikutnya.
						</p>
					) : null}

					<Button type="submit" disabled={proses} className="w-full sm:w-auto">
						{proses ? "Menyimpan…" : "Simpan Kata Sandi Baru"}
					</Button>
				</form>
			</CardContent>
		</Card>
	);
}
