"use server";

import { signIn } from "@/lib/auth";

/**
 * Server action untuk "Daftar dengan Google".
 *
 * Kenapa file terpisah, bukan server action sebaris di `daftar-form.tsx`:
 * form itu komponen KLIEN, dan ia sudah mengimpor `signIn` dari
 * `next-auth/react` untuk jalur kata sandi. Server action sebaris di sana
 * memakai `signIn` versi klien, yang melakukan fetch relatif tanpa base URL —
 * gagal di server. Mengimpor `@/lib/auth` langsung ke komponen klien juga
 * salah: modul itu memuat kredensial provider, dan bundler akan menariknya ke
 * bundel peramban.
 *
 * File "use server" ini batasnya jelas: hanya kode server yang masuk ke sini.
 */
export async function daftarDenganGoogle() {
	await signIn("google", { redirectTo: "/dashboard" });
}
