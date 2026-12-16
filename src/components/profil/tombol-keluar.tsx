"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/**
 * Tombol keluar dari sesi — sengaja ditaruh PALING BAWAH halaman profil dan
 * berwarna merah (Udi 2026-09-28: "tombol keluar harusnya di paling bawah,
 * berwarna merah").
 *
 * KENAPA di bawah, bukan menempel di kartu identitas:
 *
 * Tombol ini dulu ada di ekor `ProfilCard`, jadi muncul MENYELIP di tengah
 * halaman — persis di atas form Ganti Kata Sandi. Pengguna membacanya sebagai
 * bagian dari kartu identitas, padahal ia mengakhiri sesi. Menaruhnya di
 * urutan terakhir membuat jalur baca wajar: identitas → ganti sandi → keluar.
 *
 * KENAPA merah:
 *
 * `destructive` adalah satu-satunya aksi di halaman ini yang membuang keadaan
 * (sesi hilang, kembali ke /masuk). Varian `outline` abu-abu sebelumnya
 * menyamarkannya sebagai aksi netral, sehingga mudah tersenggol saat pengguna
 * berniat menekan tombol di dekatnya. Merah = "berhenti dan baca dulu".
 *
 * Disabled saat proses supaya tidak terkirim dua kali (dua `signOut` beruntun
 * membuat callback auth dipanggil dua kali dan sempat memicu balapan sesi).
 */
function TombolKirimKeluar() {
	const { pending } = useFormStatus();
	return (
		<Button
			type="submit"
			variant="destructive"
			disabled={pending}
			className="w-full gap-2"
		>
			<LogOut className="size-4" aria-hidden />
			{pending ? "Mengeluarkan…" : "Keluar"}
		</Button>
	);
}

export function TombolKeluar({
	signOutAction,
}: {
	signOutAction: () => Promise<void>;
}) {
	return (
		<form action={signOutAction}>
			<TombolKirimKeluar />
		</form>
	);
}
