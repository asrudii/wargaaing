import { NotifikasiDaftar } from "@/components/dashboard/notifikasi-daftar";
import type { Notifikasi } from "@/lib/services/notifikasi";
import { ambilNotifikasi } from "@/lib/services/notifikasi";

/**
 * Notifikasi dashboard (menggantikan AntreanBanner + PendingUsersBanner).
 *
 * Server Component: hitungannya dibaca dari snapshot Sheets yang sudah
 * di-cache, jadi tidak perlu endpoint atau polling tambahan.
 *
 * Tidak merender apa pun kalau kosong. Wadah "Notifikasi (0)" cuma melatih
 * orang mengabaikan area ini.
 *
 * PENTING — kenapa ikonnya TIDAK lagi di sini: objek `GAYA` dulu menyimpan
 * komponen lucide (`{ icon: Bell }`) dan merendernya `<g.icon />`. Komponen
 * React adalah fungsi, dan fungsi tidak boleh menyeberang batas server→client:
 * React melempar "Functions cannot be passed directly to Client Components"
 * (React #441) yang di produksi menjadi digest 3472734815 — halaman gagal
 * total, Splash "Memuat…" tak pernah hilang, form login tak ter-hydrate.
 *
 * Yang menyeberang sekarang hanya `Notifikasi[]` murni string. Pemetaan
 * nada→ikon hidup di `NotifikasiDaftar` (client), karena `nada` adalah string.
 */
export async function NotifikasiPanel({
	email,
	pengurus,
	bisaApprove,
	idRt,
}: {
	email?: string | null;
	/** Pengurus efektif (`pengurus && status === "aktif"`), bukan role mentah. */
	pengurus: boolean;
	bisaApprove: boolean;
	/** RT pemilik antrean; null = superadmin (semua RT). */
	idRt?: string | null;
}) {
	const items = await ambilNotifikasi({ email, pengurus, bisaApprove, idRt });
	if (items.length === 0) return null;

	// `items` sengaja TIDAK dipetakan di sini: seluruh pemilihan ikon/warna
	// terjadi di klien supaya tak ada fungsi yang ikut terserialisasi.
	const aman: Notifikasi[] = items.map((n) => ({
		id: n.id,
		href: n.href,
		judul: n.judul,
		detail: n.detail,
		nada: n.nada,
	}));

	return <NotifikasiDaftar items={aman} />;
}
