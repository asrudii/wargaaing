import type { Metadata } from "next";
import { SuratSaya } from "@/components/surat/surat-saya";

export const metadata: Metadata = { title: "Surat Saya — Dayamekar" };

/**
 * Alur surat warga: mengajukan & mencetak surat SENDIRI. HANYA warga.
 *
 * Udi 2026-09-28: "pengurus ngga usah ada fitur ajukan surat, pengurus hanya
 * manage surat. approve dll".
 *
 * ⚠️ Gerbangnya TIDAK di sini, melainkan di `(app)/layout.tsx` lewat
 * `<KunciSuratSaya>`. Alasannya bukan selera: `redirect()` di file ini
 * TERBUKTI tidak masuk ke output build — `/surat/saya` dirender statis saat
 * build (tanpa sesi), dan halaman ini tetap bisa dibuka `rw` maupun pengurus
 * lewat URL langsung meski `npx next build` sukses tanpa keluhan. Gerbang di
 * layout mengikuti pola yang sudah dipakai repo ini untuk hal yang sama
 * (`KunciHalaman`, yang mengunci akun belum disetujui).
 */
export default function SuratSayaPage() {
	return <SuratSaya />;
}

