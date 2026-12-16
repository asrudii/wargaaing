/**
 * ZUSTAND STORE — RT yang sedang dipilih + identitas akun pemiliknya.
 *
 * Kenapa zustand, kenapa bukan cache
 * ----------------------------------
 * `queryKey` React Query WAJIB nilai SINKRON. Tidak bisa `await` di dalamnya.
 * Karena itu RT harus tersedia saat render, dan dulu disimpan di variabel
 * modul (`let _rtCache`) + subscriber manual (30 baris) di `api/client.ts`.
 *
 * Masalahnya: nilai itu milik SATU AKUN, tapi disimpan di tempat yang
 * TIDAK mengenal akun. Saat pengurus ganti akun tanpa reload penuh
 * (Ketua RT -> Ketua RW), RT lama masih terpakai:
 *
 *   _rtCache = "02"  (sisa akun Ketua RT)
 *     -> queryKey ["donasi","02"] SUDAH ADA di cache
 *     -> halaman menampilkan data RT 02, bukan donasi RW
 *
 * Store ini menutup celah itu: setiap nilai RT DISIMPAN BERSAMA `akun`
 * pemiliknya. Begitu identitas berubah, RT lama otomatis dibuang.
 *
 * Aturan
 * ------
 * - Publik ASING jangan memanggil `setRt` langsung untuk isian dari cookie
 *   kecuali lewat `sinkronAkun()` / `setRtCache()`.
 * - `reset()` WAJIB dipanggil saat logout (lihat `signOutAction`).
 */
import { create } from "zustand";

interface RtState {
	/** RT yang sedang dipilih. "" = agregat / sesi RW (memang tanpa RT). */
	rt: string;
	/** Identitas akun pemilik nilai `rt` di atas. "" = belum diketahui. */
	akun: string;
	/** Isi RT tanpa menyentuh pemilik akun (dipakai bus switcher RT). */
	setRt: (rt: string) => void;
	/**
	 * Isi RT SEKALIGUS kunci ke akun pemiliknya.
	 * Kalau `akun` berbeda dari yang tersimpan, nilai RT lama dibuang —
	 * inilah yang mencegah data akun lama bocor ke akun baru.
	 */
	sinkronAkun: (akun: string, rt?: string) => void;
	/** Buang semua nilai. Dipanggil saat logout. */
	reset: () => void;
}

export const useRtStore = create<RtState>((set, get) => ({
	rt: "",
	akun: "",

	setRt: (rt) => {
		if (get().rt === rt) return;
		set({ rt });
	},

	sinkronAkun: (akun, rt) => {
		const s = get();
		// Akun berubah -> RT lama milik akun lama HARUS dibuang.
		if (s.akun !== akun) {
			set({ akun, rt: rt ?? "" });
			return;
		}
		if (rt !== undefined && s.rt !== rt) set({ rt });
	},

	reset: () => set({ rt: "", akun: "" }),
}));

/* ------------------------------------------------------------------ *
 * API non-React (dipakai queryFn, denganRtParam, dsb.)
 * Dipertahankan SAMA seperti sebelumnya supaya 9 berkas pemakai
 * (warga, pengaduan, surat, keluarga, donasi, ...) tidak perlu diubah.
 * ------------------------------------------------------------------ */

/** Baca RT saat ini TANPA hook — untuk pemakaian di luar React. */
export function bacaRt(): string {
	return useRtStore.getState().rt;
}

/** Set RT dari luar React (bus switcher RT / halaman publik). */
export function setRtCache(rt: string): void {
	const nilai = rt && rt !== "_all" ? rt : "";
	useRtStore.getState().setRt(nilai);
}

/** Buang semua nilai RT — dipanggil saat logout. */
export function resetRt(): void {
	useRtStore.getState().reset();
}
