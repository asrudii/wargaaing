/**
 * SUMBER TUNGGAL kunci cache React Query.
 *
 * Kenapa ada berkas ini
 * ---------------------
 * Dulu setiap `src/lib/queries/*.ts` menulis `queryKey` sendiri-sendiri.
 * Akibatnya 7 dari 13 berkas LUPA menyertakan RT di kuncinya:
 *
 *   warga.ts:31   ["warga","list"]           <- tanpa RT
 *   dokumen.ts    ["dokumen"]                <- tanpa RT
 *   registrasi.ts ["registrasi","pending"]   <- tanpa RT
 *   verifikasi.ts ["verifikasi"]             <- tanpa RT
 *   kas.ts        ["kas-publik"] / ["kas-rw"]<- tanpa RT
 *   donasi.ts:194 ["donasi","saya"]          <- tanpa RT
 *
 * Cache jadi dibagi antar-tenant. Saat pengurus ganti akun (RT -> RW)
 * tanpa reload penuh, halaman menampilkan data akun LAMA.
 *
 * Aturan berkas ini
 * -----------------
 * 1. HANYA di sini kunci ditulis. Berkas query WAJIB memakai `qk.*`.
 * 2. Setiap kunci ber-tenant WAJIB menerima `rt` sebagai argumen pertama.
 *    Karena argumennya wajib, lupa mengisi RT = GAGAL TYPECHECK — bukan
 *    bug senyap yang baru ketahuan di produksi.
 * 3. `rt` boleh "" (agregat / sesi RW yang memang tanpa RT), tapi tidak
 *    boleh dihilangkan dari kunci.
 *
 * Kunci yang memang lintas-tenant (branding, tenant-publik, registrasi
 * publik) ditandai `GLOBAL` dan sengaja TIDAK menerima `rt`.
 */

/** Akar kunci per-domain. Dipakai `invalidateQueries` supaya tidak perlu
 *  menyebut RT (invalidasi seluruh cabang domain untuk tenant mana pun). */
export const ROOT = {
	donasi: "donasi",
	kas: "kas",
	warga: "warga",
	keluarga: "keluarga",
	surat: "surat",
	pengaduan: "pengaduan",
	dokumen: "dokumen",
	verifikasi: "verifikasi",
	registrasi: "registrasi",
	dashboard: "dashboard",
	branding: "branding",
	tenant: "tenant-publik",
} as const;

export const qk = {
	/* ---- per-tenant (WAJIB rt) ---- */
	donasi: (rt: string) => [ROOT.donasi, rt] as const,
	donasiDetail: (rt: string, id: string | null) =>
		[ROOT.donasi, rt, id] as const,
	donasiSaya: (rt: string) => [ROOT.donasi, "saya", rt] as const,

	kas: (rt: string, qs: string) => [ROOT.kas, rt, qs] as const,
	kasRw: (rt: string, qs: string) => [ROOT.kas, "rw", rt, qs] as const,

	warga: (rt: string) => [ROOT.warga, "list", rt] as const,
	wargaDetail: (rt: string, id: string | null) =>
		[ROOT.warga, "detail", rt, id] as const,

	keluarga: (rt: string) => [ROOT.keluarga, "list", rt] as const,
	keluargaDetail: (rt: string, id: string | null) =>
		[ROOT.keluarga, "detail", rt, id] as const,

	surat: (rt: string) => [ROOT.surat, rt] as const,
	suratSaya: (rt: string) => [ROOT.surat, "saya", rt] as const,

	pengaduan: (rt: string) => [ROOT.pengaduan, rt] as const,

	dokumen: (rt: string) => [ROOT.dokumen, rt] as const,

	verifikasi: (rt: string) => [ROOT.verifikasi, rt] as const,

	dashboard: (rt: string) => [ROOT.dashboard, "ringkasan", rt] as const,

	/* ---- GLOBAL (sengaja lintas-tenant) ---- */
	donasiPublik: (rt: string) => [ROOT.donasi, "publik", rt] as const,
	kasPublik: (qs: string) => [ROOT.kas, "publik", qs] as const,
	registrasiKlaim: () => [ROOT.registrasi, "klaim"] as const,
	registrasiPending: () => [ROOT.registrasi, "pending"] as const,
	branding: () => [ROOT.branding] as const,
	tenantPublik: () => [ROOT.tenant] as const,
};
