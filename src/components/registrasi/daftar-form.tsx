"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { daftarDenganGoogle } from "@/app/(auth)/daftar/actions";
import { Field } from "@/components/shared/field";
import { GoogleIcon } from "@/components/shared/google-icon";
import { PasswordInput } from "@/components/shared/password-input";
import { GalatForm } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ApiError } from "@/lib/api/client";
import { useDaftarAkun } from "@/lib/queries/akun";

/**
 * Form daftar akun: nama, username, email, kata sandi — semuanya wajib.
 *
 * Setelah daftar berhasil ia LANGSUNG masuk (kata sandi masih ada di state) lalu
 * dibawa ke /lengkapi. Tanpa itu warga mendarat di /masuk lagi dan harus
 * mengetik ulang — padahal ia baru saja membuktikan kata sandinya.
 *
 * Akun tetap `pending`: bisa masuk, belum berhak apa pun sampai Ketua RT setuju.
 */
export function DaftarForm() {
	const router = useRouter();
	const daftar = useDaftarAkun();
	const [nama, setNama] = useState("");
	const [username, setUsername] = useState("");
	const [email, setEmail] = useState("");
	const [kataSandi, setKataSandi] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	async function kirim(e: React.FormEvent) {
		e.preventDefault();
		setError("");
		setLoading(true);
		try {
			await daftar.mutateAsync({
				nama,
				username,
				email,
				kata_sandi: kataSandi,
			});
			const res = await signIn("credentials", {
				identitas: username,
				password: kataSandi,
				redirect: false,
			});
			if (res?.error) {
				// Akunnya sudah ada; yang gagal cuma auto-masuk. Arahkan ke /masuk
				// dengan pesan, jangan tampak seperti "pendaftaran gagal".
				router.replace("/masuk?daftar=ok");
				return;
			}
			router.replace("/lengkapi");
			router.refresh();
		} catch (err) {
			setError(
				err instanceof ApiError ? err.message : "Gagal mendaftar. Coba lagi.",
			);
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="space-y-4">
			{/* Google DI ATAS form: warga yang punya akun Google tidak perlu
			    mengarang kata sandi baru. Aksi-nya ada di actions.ts — lihat
			    catatan di sana soal kenapa tidak sebaris di sini. */}
			<form action={daftarDenganGoogle}>
				<Button
					type="submit"
					variant="outline"
					className="h-11 w-full justify-center gap-3 text-base"
				>
					<span className="grid size-5 shrink-0 place-items-center rounded-full bg-white">
						<GoogleIcon className="size-4" />
					</span>
					Daftar dengan Google
				</Button>
			</form>

			<div className="flex items-center gap-3">
				<Separator className="flex-1" />
				<span className="shrink-0 text-muted-foreground text-sm">atau</span>
				<Separator className="flex-1" />
			</div>

			<form onSubmit={kirim} className="space-y-4">
				<Field label="Nama lengkap" required>
					<Input
						autoComplete="name"
						value={nama}
						onChange={(e) => setNama(e.target.value)}
						className="h-11"
						required
					/>
				</Field>

				<Field label="Username" required>
					<Input
						autoComplete="username"
						value={username}
						onChange={(e) => setUsername(e.target.value)}
						className="h-11"
						required
					/>
				</Field>
				<p className="-mt-2 text-muted-foreground text-xs">
					3–30 huruf/angka, tanpa spasi. Dipakai untuk masuk.
				</p>

				<Field label="Email" required>
					<Input
						type="email"
						autoComplete="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						className="h-11"
						required
					/>
				</Field>

				<Field label="Kata sandi" required>
					<PasswordInput
						autoComplete="new-password"
						value={kataSandi}
						onChange={(e) => setKataSandi(e.target.value)}
						className="h-11"
						required
					/>
				</Field>
				<p className="-mt-2 text-muted-foreground text-xs">
					Minimal 5 karakter. Huruf besar dan angka bebas, tidak wajib.
				</p>

				<GalatForm pesan={error} />

				<Button
					type="submit"
					disabled={loading}
					className="h-12 w-full justify-center gap-2 text-base"
				>
					{loading ? (
						<Loader2 className="size-4 animate-spin" />
					) : (
						<UserPlus className="size-4" />
					)}
					Daftar
				</Button>
			</form>
		</div>
	);
}
