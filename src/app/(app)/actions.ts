"use server";

import { signOut } from "@/lib/auth";

/**
 * Keluar dari akun. Satu-satunya jalan keluar yang benar: tombol yang memanggil
 * ini. Link ke `/` akan diputar balik oleh proxy + layout (sesi masih ada →
 * `/dashboard`).
 *
 * Server action, jadi dipakai baik oleh `AppShell` (menu pengguna) maupun oleh
 * kartu status akun yang belum diverifikasi.
 */
export async function signOutAction() {
	await signOut({ redirectTo: "/masuk" });
}
