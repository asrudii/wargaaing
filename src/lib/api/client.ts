import axios from "axios";
import { useSyncExternalStore } from "react";
import { ulid } from "ulid";
import { onRtChange } from "@/lib/tenant/rt-bus";
import { bacaRt, setRtCache, useRtStore } from "@/lib/tenant/rt-store";

/**
 * Langganan khusus `?rt=` di URL (dipakai `useRtPublik`).
 * Berbeda dari store zustand: nilainya datang dari `window.location`,
 * bukan dari pilihan tersimpan, jadi tidak ikut ter-reset saat logout.
 */
const urlRtSubs = new Set<() => void>();
function subscribeUrlRt(fn: () => void): () => void {
	urlRtSubs.add(fn);
	return () => urlRtSubs.delete(fn);
}

/**
 * Single API instance for browser → /api/v1 (§5.3.2). Interceptor unwraps
 * the { data, error } envelope and throws a typed ApiError so React Query's
 * onError can branch on `status`. Axios lives here and only here.
 */
export const api = axios.create({ baseURL: "/api/v1", timeout: 15_000 });

/**
 * Halaman yang memang dibuka TANPA akun.
 *
 * Dipakai interceptor 401: di halaman ini tamu tidak punya sesi, jadi 401
 * adalah keadaan NORMAL, bukan tanda cookie basi. Tanpa daftar ini, tamu yang
 * membuka `/dokumen-publik` langsung dibuang ke `/masuk` — dan itu terlihat
 * seperti "dokumen publiknya tidak muncul" (Udi 2026-09-28).
 *
 * Ditulis sebagai regex yang diuji ke `pathname` (tanpa query), jadi
 * `/pengaduan?rt=01` tetap cocok.
 */
const HalamanPublik: RegExp[] = [
	/^\/dokumen-publik\/?$/,
	/^\/pengaduan\/?$/,
	/^\/cek-aduan\/?$/,
	/^\/daftar-kk\/?$/,
	/^\/cek-kk\/?$/,
	/^\/panduan\/?$/,
	// Donasi publik: tamu berdonasi tanpa akun, dan satu-satunya endpoint yang
	// dipanggilnya memang tidak butuh sesi. Tanpa entri ini, 401 pada saat
	// registry kosong akan membuang tamu ke /masuk — dan itu terbaca seperti
	// "donasi publiknya tidak bisa dibuka".
	/^\/donasi-publik\/?$/,
];

/**
 * Timeout khusus UNGGAH berkas. Timeout axios/XHR mencakup SELURUH permintaan,
 * termasuk mengirim badannya — bukan cuma menunggu balasan. 15 detik cukup
 * untuk semua panggilan JSON, tapi berkas 2 MB di uplink 1,3 Mbps sudah lewat
 * 12 detik: berkas yang form sendiri janjikan diterima akan digugurkan di klien
 * sebelum server selesai membacanya. Batas sebenarnya tetap ditegakkan server
 * (`MAKS_UKURAN_BERKAS`, 20 unggahan/jam), jadi angka di sini hanya jaring
 * pengaman agar unggahan yang benar-benar macet tidak menggantung selamanya.
 */
export const TIMEOUT_UNGGAH_MS = 5 * 60_000;

/**
 * Pesan bawaan untuk galat yang TIDAK membawa pesan dari server (koneksi mati,
 * badan non-JSON, 413 dari platform). Tanpa ini `message` jatuh ke `code`, dan
 * pengurus melihat token mentah — "NETWORK" — di dialog.
 */
function pesanGalatBawaan(status: number, code: string): string {
	if (code === "NETWORK" && status === 0)
		return "Gagal menghubungi server. Periksa koneksi lalu coba lagi.";
	if (status === 413 || code === "FUNCTION_PAYLOAD_TOO_LARGE")
		return "Berkas terlalu besar untuk diunggah. Coba berkas yang lebih kecil.";
	return "Terjadi kesalahan di server. Coba lagi sebentar lagi.";
}

export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string,
		message?: string,
		/**
		 * Daftar issue Zod mentah dari 422. Disimpan supaya form bisa menempelkan
		 * tiap pesan ke field-nya (`pesanPerField`), bukan cuma menampilkan yang
		 * pertama di bawah form lalu memaksa warga menebak sisanya.
		 */
		public issues?: unknown,
	) {
		super(message ?? pesanGalatBawaan(status, code));
	}
}

api.interceptors.request.use((config) => {
	config.headers.set("x-request-id", ulid());
	return config;
});

api.interceptors.response.use(
	(res) => res.data?.data ?? res.data,
	(err) => {
		const status = err.response?.status ?? 0;
		const code = err.response?.data?.error?.code ?? "NETWORK";
		// 401 = cookie sesi basi (rotasi Auth.js 5 / kedaluwarsa) — halaman
		// masih terbuka tapi semua API mati. Bounce ke /masuk diam-diam.
		// 403 JANGAN di-bounce: sesi valid, role saja kurang — tampilkan
		// pesannya (guard sudah bawa message).
		//
		// PENGECUALIAN halaman PUBLIK (Udi 2026-09-28): di `/dokumen-publik`,
		// `/pengaduan`, `/daftar-kk` dst. tamu memang TIDAK punya sesi. Kalau
		// 401 tetap mem-bounce, tamu yang membuka halaman publik langsung
		// dibuang ke /masuk — persis kesan "tidak muncul di publik" yang
		// dilaporkan, walaupun berkasnya sudah ditandai publik.
		//
		// `typeof window` diperiksa LEBIH DULU: interceptor ini juga jalan di
		// server saat SSR, dan tanpa penjagaan itu `window` melempar
		// ReferenceError sebelum kondisi 401 sempat dinilai.
		const bisaPakaiWindow = typeof window !== "undefined";
		const lintasan = bisaPakaiWindow ? window.location.pathname : "";
		const diHalamanPublik =
			bisaPakaiWindow && HalamanPublik.some((p) => p.test(lintasan));
		if (
			status === 401 &&
			bisaPakaiWindow &&
			!diHalamanPublik &&
			!/\/masuk$/.test(lintasan)
		) {
			window.location.assign("/masuk");
		}
		const message =
			err.response?.data?.error?.message ??
			// Zod 422s carry `issues`, not `message` — surface the first one so
			// users see "No. KK harus 16 digit angka", not the raw code.
			err.response?.data?.error?.issues?.[0]?.message;
		return Promise.reject(
			new ApiError(status, code, message, err.response?.data?.error?.issues),
		);
	},
);

/**
 * RT yang sedang dipilih + identitas akun pemiliknya.
 *
 * DULU di sini ada state RT manual (variabel modul + subscriber sendiri,
 * ~30 baris) yang TIDAK mengenal akun.
 * Nilainya milik SATU AKUN tetapi disimpan di tempat yang TIDAK mengenal
 * akun, sehingga ganti akun tanpa reload (Ketua RT -> Ketua RW) masih
 * memakai RT akun lama -> data akun lama ikut tampil.
 *
 * Sekarang state itu pindah ke zustand (`@/lib/tenant/rt-store`) yang
 * menyimpan RT BERSAMA akun pemiliknya. Nama ekspor di bawah dipertahankan
 * supaya 9 berkas pemakai (warga, pengaduan, surat, keluarga, donasi, ...)
 * tidak perlu diubah.
 */
export function useRt(): string {
	return useRtStore((s) => s.rt);
}

export async function getSelectedRt(): Promise<string> {
	const ada = bacaRt();
	if (ada !== "") return ada;
	try {
		const res = await fetch("/api/v1/tenant/selected");
		if (res.ok) {
			const j = await res.json();
			const rt = j?.data?.selected?.id_rt ?? "";
			const nilai = rt === "_all" ? "" : rt;
			setRtCache(nilai);
			return nilai;
		}
	} catch {}
	return "";
}

// Switcher RT berubah → tulis ke store zustand. Store-lah yang memicu
// re-render hook `useRt()` (queryKey per-RT berganti → refetch membawa RT
// baru di URL DAN di key).
if (typeof window !== "undefined") {
	onRtChange((rt) => setRtCache(rt));
}

/** Build a URL with ?rt= appended if a specific RT is selected. */
export function withRtParam(endpoint: string, rt: string): string {
	if (!rt) return endpoint;
	const sep = endpoint.includes("?") ? "&" : "?";
	// Halaman donasi publik juga melayani kegiatan MILIK RW: penandanya
	// `rw:<kode>` (Udi 2026-10-01, cakupan "publik") — bukan RT, jadi
	// parameternya `?rw=`, bukan `?rt=`.
	if (rt.startsWith(PENANDA_RW))
		return `${endpoint}${sep}rw=${encodeURIComponent(rt.slice(PENANDA_RW.length))}`;
	return `${endpoint}${sep}rt=${encodeURIComponent(rt)}`;
}

/** Penanda pilihan "Wilayah RW" di pemilih RT halaman publik. */
export const PENANDA_RW = "rw:";

/**
 * RT yang harus dipakai halaman TANPA AKUN.
 *
 * Tamu tak punya cookie `selected_rt`, jadi `useRt()` selalu "" di halaman
 * publik — tautan unduh kehilangan `?rt=`, route menolak, dan tombol Unduh
 * tampak rusak. Taman lawan `/formulir` menambal ini di klien; untuk
 * `/dokumen` (Udi 2026-09-28) nilai `?rt=` di URL halaman dipakai lebih dulu.
 *
 * Urutan: `?rt=` di URL -> RT yang tersimpan di peramban (warga yang sudah
 * pernah masuk) -> "(slug)"/apa pun dari pemanggil.
 */
export function useRtPublik(cadangan = ""): string {
	// `?rt=` dari URL: tetap dibaca dari `window.location`, bukan store, karena
	// tamu memang tak punya pilihan RT tersimpan.
	const dariUrl = useSyncExternalStore(
		subscribeUrlRt,
		() => {
			if (typeof window === "undefined") return "";
			return new URLSearchParams(window.location.search).get("rt") ?? "";
		},
		() => "",
	);
	// `useRt()` dipanggil TANPA syarat (aturan hooks) — nilainya baru dipakai
	// kalau URL tak menyebut RT.
	const dariCookie = useRt();
	return dariUrl || dariCookie || cadangan;
}

/**
 * Simpan RT untuk halaman tanpa akun.
 *
 * Tamu tidak punya cookie `selected_rt` yang bisa diandalkan, jadi begitu
 * halaman publik tahu RT mana yang sedang tampil (dari `?rt=` atau karena
 * hanya ada satu RT), nilainya ditaruh di store yang sama dengan `useRt()`.
 * Dengan begitu `withRtParam` dan tautan unduh ikut membawa `?rt=` yang benar
 * tanpa perlu setiap komponen tahu soal URL.
 *
 * Sengaja TIDAK menulis cookie: halaman publik tak boleh meninggalkan jejak
 * pilihan RT di peramban tamu, dan store zustand sudah cukup untuk sesi ini.
 */
