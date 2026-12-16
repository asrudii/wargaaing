"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Akun yang belum disetujui tidak boleh menyusuri halaman lain. Sidebar &
 * bottom nav sudah terkunci, tapi URL bisa diketik manual — dan itu dulu
 * membuat warga pending mendarat di halaman pengurus (yang isinya kosong
 * karena API-nya kini menolak, tapi tetap membingungkan).
 *
 * `/dashboard` tetap boleh: di sanalah kartu status akun berada.
 */
export function KunciHalaman({ aktif }: { aktif: boolean }) {
	const pathname = usePathname();
	const router = useRouter();

	useEffect(() => {
		if (!aktif && pathname !== "/dashboard") router.replace("/dashboard");
	}, [aktif, pathname, router]);

	return null;
}
