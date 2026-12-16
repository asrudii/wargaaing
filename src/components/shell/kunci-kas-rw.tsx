"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Warga & pengurus RT tidak boleh membuka buku kas RW.
 *
 * Udi 2026-09-28: "kas rw itu harus punya sendiri… private untuk RW seperti
 * per RT". Buku RW berisi uang RW; ia bukan kas RT mana pun.
 *
 * ⚠️ Mengapa komponen KLIEN, bukan `redirect()` di halaman `/kas-rw`: sudah
 * TERBUKTI di `/surat/saya` bahwa `redirect()` di halaman statis tidak masuk
 * ke output build, sehingga tidak berpengaruh sama sekali. Repo ini memakai
 * komponen klien untuk gerbang yang bergantung sesi (lihat `KunciHalaman`).
 *
 * Pagar API (`bolehLihatKasRw` di route) tetap ada dan tetap yang utama —
 * ini hanya mencegah halaman kosong tampil untuk peran yang salah.
 */
export function KunciKasRw({ bolehLihatKasRw }: { bolehLihatKasRw: boolean }) {
	const pathname = usePathname();
	const router = useRouter();

	useEffect(() => {
		if (!bolehLihatKasRw && pathname === "/kas-rw") {
			router.replace("/dashboard");
		}
	}, [bolehLihatKasRw, pathname, router]);

	return null;
}
