"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Kolom kata sandi dengan tombol lihat/sembunyikan.
 *
 * Dipakai di /masuk dan /daftar — karena itu komponen bersama, bukan disalin dua
 * kali. Mengetik kata sandi panjang di papan ketik HP rawan salah ketik, dan
 * tanpa cara melihat isinya satu huruf salah = "sandi salah" tanpa penjelasan.
 *
 * Tombolnya `type="button"` supaya tidak men-submit form saat ditekan, dan
 * `aria-label` karena isinya cuma ikon.
 */
export function PasswordInput({
	className,
	...props
}: Omit<React.ComponentProps<typeof Input>, "type">) {
	const [terlihat, setTerlihat] = useState(false);

	return (
		<div className="relative">
			<Input
				{...props}
				type={terlihat ? "text" : "password"}
				// Ruang kanan untuk tombol: tanpa pr-10 teks panjang menabrak ikon.
				className={cn("pr-10", className)}
			/>
			<button
				type="button"
				onClick={() => setTerlihat((v) => !v)}
				aria-label={terlihat ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
				aria-pressed={terlihat}
				className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
			>
				{terlihat ? (
					<EyeOff className="size-4" />
				) : (
					<Eye className="size-4" />
				)}
			</button>
		</div>
	);
}
