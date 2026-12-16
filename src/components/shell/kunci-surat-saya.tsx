"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Pengurus & `rw` tidak boleh membuka `/surat/saya`.
 *
 * Udi 2026-09-28: "pengurus ngga usah ada fitur ajukan surat, pengurus hanya
 * manage surat. approve dll". Menyembunyikan tautannya dari menu TIDAK cukup:
 * alamatnya masih bisa diketik langsung, dan itu dulu benar-benar berhasil.
 *
 * ⚠️ Mengapa komponen KLIEN, bukan `redirect()` di halaman `/surat/saya`: sudah
 * dicoba, dan TERBUKTI tidak bekerja. Halaman `/surat/saya` dirender statis saat
 * build tanpa sesi, sehingga `redirect()`-nya tidak pernah masuk ke output
 * build — `npx next build` sukses, tapi `rw` dan pengurus tetap bisa membuka
 * halamannya. Ini pola yang sama dengan `KunciHalaman` di sebelah; repo ini
 * memakai komponen klien untuk gerbang yang bergantung sesi.
 *
 * `bolehSuratSaya` dipakai, bukan `bolehFiturWarga`: yang terakhir hanya
 * mengecualikan `rw`, sehingga justru MELOLOSKAN ketua/sekretaris/superadmin.
 */
export function KunciSuratSaya({
	bolehSuratSaya,
}: {
	bolehSuratSaya: boolean;
}) {
	const pathname = usePathname();
	const router = useRouter();

	useEffect(() => {
		if (!bolehSuratSaya && pathname === "/surat/saya") router.replace("/surat");
	}, [bolehSuratSaya, pathname, router]);

	return null;
}
