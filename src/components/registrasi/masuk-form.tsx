"use client";

import { Loader2, LogIn } from "lucide-react";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { PasswordInput } from "@/components/shared/password-input";
import { GalatForm } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/client";
import { masukKeDasbor } from "@/lib/auth/transisi-masuk";
import { pesanMasuk } from "@/lib/auth/pesan-masuk";

/**
 * Form masuk dengan username ATAU email + kata sandi.
 *
 * Satu kolom identitas, bukan dua: warga tidak perlu tahu "tipe akun" yang ia
 * punya, dan kolom kedua cuma menambah pilihan yang bisa salah ditekan di HP.
 *
 * `redirect: false` dipakai supaya kegagalan bisa ditampilkan di dalam kartu.
 * Kalau dibiarkan redirect, Auth.js melempar balik ke /masuk dengan
 * `?error=CredentialsSignin` dan pesannya hilang di muat ulang halaman.
 */
export function MasukForm() {
	const [identitas, setIdentitas] = useState("");
	const [kataSandi, setKataSandi] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	async function kirim(e: React.FormEvent) {
		e.preventDefault();
		setError("");
		setLoading(true);
		try {
			const res = await signIn("credentials", {
				identitas,
				password: kataSandi,
				redirect: false,
			});
			if (res?.error) {
				// Pesan dipusatkan di `pesanMasuk()`: ia TETAP tidak membedakan
				// "username tak ada" dari "sandi salah" (anti user-enumeration),
				// tapi juga tidak menyebut kegagalan server (kuota Sheets habis)
				// sebagai "sandi salah" — bug 20 Sep.
				setError(pesanMasuk(res));
				return;
			}
			// WAJIB muat ulang dokumen penuh — sengaja BUKAN `router.replace()`
			// + `router.refresh()`. Navigasi lunak mempertahankan cache React
			// Query akun lama, sehingga akun berikutnya melihat data pemilik
			// sebelumnya sampai ia menekan refresh. Alasan lengkap + riwayat
			// salahnya ada di `@/lib/auth/transisi-masuk`.
			masukKeDasbor();
		} catch (err) {
			setError(
				err instanceof ApiError ? err.message : "Gagal masuk. Coba lagi.",
			);
		} finally {
			setLoading(false);
		}
	}

	return (
		<form onSubmit={kirim} className="space-y-4">
			<div className="space-y-1.5">
				<Label htmlFor="m-identitas">Username atau email</Label>
				<Input
					id="m-identitas"
					name="identitas"
					autoComplete="username"
					value={identitas}
					onChange={(e) => setIdentitas(e.target.value)}
					className="h-11"
					required
				/>
			</div>

			<div className="space-y-1.5">
				<Label htmlFor="m-sandi">Kata sandi</Label>
				<PasswordInput
					id="m-sandi"
					name="password"
					autoComplete="current-password"
					value={kataSandi}
					onChange={(e) => setKataSandi(e.target.value)}
					className="h-11"
					required
				/>
			</div>

			<GalatForm pesan={error} />

			<Button
				type="submit"
				disabled={loading}
				className="h-12 w-full justify-center gap-2 text-base"
			>
				{loading ? (
					<Loader2 className="size-4 animate-spin" />
				) : (
					<LogIn className="size-4" />
				)}
				Masuk
			</Button>
		</form>
	);
}
