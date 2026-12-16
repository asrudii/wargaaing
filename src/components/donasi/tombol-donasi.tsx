import { infoDonasi } from "@/lib/donasi-pembuat";
import { TombolDonasiKlien } from "./tombol-donasi-klien";

/**
 * Tombol dukungan pengembang.
 *
 * Komponen SERVER, dan itu disengaja: `infoDonasi()` dipanggil di sini lalu
 * hasilnya diturunkan sebagai prop. Komponen klien tidak boleh menghitung sendiri
 * karena nilainya berbeda antara server & bundle klien.
 *
 * Tautannya di-HARDCODE di `@/lib/donasi-pembuat` (Udi 2026-09-28, "hardcode
 * tolol"). Sebelumnya dibaca dari env `DONASI_SAWERIA_URL`, dan akibatnya
 * tombolnya tidak pernah muncul di staging — Vercel hanya menyuntikkan env saat
 * deploy dimulai, jadi mengubahnya menuntut login + redeploy manual.
 *
 * ── Kenapa ada prop `pengurus` (Udi 2026-09-28) ─────────────────────────────
 *
 * "tombol donasi saya atau history donasi ngga usah muncul di pengurus."
 *
 * Pengurus (termasuk Ketua RW) yang mengelola kas dan menagih iuran warga tidak
 * pantas melihat ajakan mentraktir pengembang — apalagi di halaman Pengaturan
 * miliknya. Yang diuntungkan fitur ini adalah WARGA yang memakai aplikasinya,
 * jadi tombolnya hanya untuk mereka (dan tamu di halaman publik).
 *
 * Prop ini WAJIB diisi eksplisit oleh pemanggil: nilai bawaan `false` akan
 * diam-diam menampilkan tombolnya di halaman pengurus kalau ada pemanggil baru
 * yang lupa. Karena itu tipenya sengaja tidak punya nilai bawaan.
 */
export function TombolDonasi({
	pengurus,
	variasi = "footer",
}: {
	/** `true` = yang melihat adalah pengurus → tombol TIDAK dirender. */
	pengurus: boolean;
	variasi?: "footer" | "menu";
}) {
	if (pengurus) return null;

	const info = infoDonasi();
	if (!info.aktif) return null;

	return (
		<TombolDonasiKlien
			tautan={info.tautan}
			username={info.username}
			variasi={variasi}
		/>
	);
}
