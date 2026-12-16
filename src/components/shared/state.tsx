"use client";

import {
	AlertTriangle,
	CheckCircle2,
	FileStack,
	FileText,
	HeartHandshake,
	HandCoins,
	Inbox,
	Loader2,
	MapPin,
	Search,
	SearchX,
	ShieldCheck,
	UserCheck,
	Users,
	UserX,
	Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Nama ikon untuk `Kosong` / `Galat` / `Peringatan`.
 *
 * Prop ikon ini dulu bertipe `React.ElementType` — yaitu KOMPONEN, dan
 * komponen React adalah FUNGSI. Ketiga komponen di berkas ini Client Component
 * ("use client"), sementara banyak pemanggilnya Server Component (mis.
 * `src/app/(app)/kas/page.tsx`, `/warga`, `/aduan`, `/surat`, `/dokumen`,
 * `/donasi`). Fungsi TIDAK boleh menyeberang batas server→client, jadi React
 * melempar "Functions cannot be passed directly to Client Components" →
 * React #441. Di produksi itu muncul sebagai digest 3472734815: halaman gagal
 * total, Splash "Memuat…" tak pernah hilang, form login tak ter-hydrate.
 *
 * Ini sebabnya `rw` tampak "ditolak di 9 halaman": kesembilannya memakai
 * guard yang merender `<Kosong ikon={...}>` dari Server Component — persis
 * pola yang dilarang. Bukan soal izin `rw`, soal serialisasi.
 *
 * Sekarang yang menyeberang hanya NAMA (string). Pemetaannya hidup di sini,
 * di berkas yang sudah ber-"use client", jadi tidak ada fungsi yang dikirim.
 */
export type NamaIkon =
	| "aduan"
	| "akun"
	| "berkas"
	| "cekGagal"
	| "cari"
	| "dokumen"
	| "donasi"
	| "donasiWarga"
	| "kas"
	| "lokasi"
	| "pendaftar"
	| "surat"
	| "warga"
	| "wargaX"
	| "berhasil";

const IKON: Record<NamaIkon, React.ElementType> = {
	aduan: Inbox,
	akun: ShieldCheck,
	berkas: FileStack,
	cekGagal: SearchX,
	cari: Search,
	dokumen: FileText,
	donasi: HeartHandshake,
	donasiWarga: HandCoins,
	kas: Wallet,
	lokasi: MapPin,
	pendaftar: UserCheck,
	surat: FileText,
	warga: Users,
	wargaX: UserX,
	berhasil: CheckCircle2,
};

/**
 * Terima NAMA ikon (`NamaIkon`) ATAU komponen — kedua bentuk itu dibedakan
 * lewat `typeof`. Komponen tetap diterima supaya pemanggil di Client Component
 * (yang boleh mengirim fungsi) tidak perlu diubah.
 */
type IkonProp = NamaIkon | React.ElementType | null | undefined;

function resolveIkon(ikon: IkonProp): React.ElementType | null {
	if (!ikon) return null;
	if (typeof ikon === "string") return IKON[ikon as NamaIkon] ?? null;
	return ikon as React.ElementType;
}

/**
 * Tiga keadaan seragam untuk SELURUH aplikasi: memuat, kosong, galat.
 *
 * Sebelumnya tiap halaman menyusun sendiri. Hasilnya 8 tampilan "belum ada
 * data" yang berbeda-beda, 6 kotak galat dengan gaya berlainan, dan satu halaman
 * yang galatnya TAMPAK PERSIS seperti data kosong — pengurus tidak bisa
 * membedakan "tidak ada warga" dari "gagal membaca data".
 *
 * Aturan pemakaian:
 *   - Daftar/tabel kosong karena memang belum ada data  -> <Kosong>
 *   - Kosong karena filter/pencarian tidak cocok        -> <Kosong ikon="cari">
 *   - Gagal memuat (isError / error)                    -> <Galat> (JANGAN <Kosong>)
 *   - Sedang memuat daftar pendek                       -> <Memuat>
 *   - Sedang memuat tabel/daftar panjang                -> TableSkeleton
 *
 * Perbedaan kosong vs galat itu WAJIB terlihat: kosong bergaris putus-putus
 * (netral, "belum ada"), galat berlatar merah (butuh tindakan). Kalau keduanya
 * tampak sama, warga menunggu data yang sebenarnya gagal dimuat.
 */

/**
 * Baris memuat ringkas: spinner + label. Untuk daftar panjang pakai
 * `TableSkeleton` / `FormSkeleton` dari loading-skeletons.tsx supaya tata
 * letaknya tidak melompat saat data tiba.
 */
export function Memuat({
	label = "Memuat…",
	className = "",
}: {
	label?: string;
	className?: string;
}) {
	return (
		<div
			role="status"
			aria-live="polite"
			className={`flex items-center justify-center gap-2 py-8 text-muted-foreground text-sm ${className}`}
		>
			<Loader2 className="size-4 animate-spin" aria-hidden />
			{label}
		</div>
	);
}

/**
 * Keadaan kosong. Netral: garis putus-putus, ikon redup, tanpa warna peringatan.
 *
 * `aksi` untuk jalan keluar ("Tambah KK", "Buka donasi baru"). Keadaan kosong
 * tanpa jalan keluar hanya memberi tahu, tidak menolong.
 */
export function Kosong({
	ikon,
	judul,
	petunjuk,
	aksi,
	className = "",
}: {
	/** Nama ikon (mis. "kas") — JANGAN komponen, lihat `NamaIkon`. */
	ikon?: IkonProp;
	judul: ReactNode;
	petunjuk?: ReactNode;
	aksi?: ReactNode;
	className?: string;
}) {
	const Ikon = resolveIkon(ikon);
	return (
		<div
			className={`flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center ${className}`}
		>
			{Ikon ? (
				<Ikon className="mx-auto size-8 text-muted-foreground/60" aria-hidden />
			) : null}
			<p className="mt-3 text-muted-foreground text-sm">{judul}</p>
			{petunjuk ? (
				<p className="mt-1 max-w-sm text-muted-foreground/80 text-xs">
					{petunjuk}
				</p>
			) : null}
			{aksi ? <div className="mt-4">{aksi}</div> : null}
		</div>
	);
}

/**
 * Galat RINGKAS untuk DI DALAM form — satu baris, tanpa ikon.
 *
 * Dipakai untuk galat yang muncul setelah menekan tombol kirim ("Password
 * salah", "Nomor HP sudah terdaftar"). Di situ `Galat` yang penuh terlalu
 * berat: formnya sudah punya banyak elemen, dan kotak besar di bawah tombol
 * mendorong tata letak. Tapi gayanya WAJIB sama di semua form — dulu tiga form
 * memakai `rounded-lg bg-destructive/10` dan dua form memakai
 * `rounded-md bg-destructive/10`, jadi kelihatan beda padahal maksudnya sama.
 *
 * `role="alert"` supaya pembaca layar mengumumkannya; ini bukan hiasan.
 */
export function GalatForm({
	pesan,
	className = "",
}: {
	pesan: ReactNode;
	className?: string;
}) {
	if (!pesan) return null;
	return (
		<p
			role="alert"
			className={`rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm ${className}`}
		>
			{pesan}
		</p>
	);
}

/**
 * Blok peringatan: perlu dibaca, tapi BUKAN galat dan BUKAN daftar kosong.
 *
 * Dulu delapan blok ditulis sendiri dengan enam ejaan berbeda — `bg-amber-500/10`
 * vs `bg-amber-50`, `rounded-md` vs `rounded-lg`, `border-amber-200` vs `-300`
 * vs `-500/40` — jadi kelihatan beda padahal maksudnya sama: "baca ini sebelum
 * lanjut". `role="status"` (bukan `alert`) karena isinya tak menghalangi.
 */
export function Peringatan({
	ikon,
	children,
	className = "",
}: {
	/** Nama ikon (string) atau komponen; default ikon peringatan. */
	ikon?: IkonProp;
	children: ReactNode;
	className?: string;
}) {
	const Ikon = ikon === undefined ? AlertTriangle : resolveIkon(ikon);
	return (
		<div
			role="status"
			className={`flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-700 text-sm dark:text-amber-400 ${className}`}
		>
			{Ikon ? <Ikon className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
			<div className="min-w-0">{children}</div>
		</div>
	);
}

/**
 * Keadaan galat. Berlatar merah + ikon peringatan supaya tidak bisa tertukar
 * dengan daftar kosong, dan `onCobaLagi` memberi jalan keluar.
 *
 * Kalau `onCobaLagi` tidak diisi, tombolnya tidak muncul — lebih baik tanpa
 * tombol daripada tombol yang tidak melakukan apa-apa.
 *
 * `aksi` untuk jalan keluar yang bukan "coba lagi" (mis. lompat ke langkah
 * form yang belum lengkap).
 *
 * `ikon={null}` untuk galat yang sudah berada DI DALAM kotak lain (mis. catatan
 * perbaikan di dalam kartu status KK) — ikon kedua di situ jadi riuh.
 */
export function Galat({
	judul = "Gagal memuat data.",
	pesan,
	onCobaLagi,
	labelCobaLagi = "Coba lagi",
	aksi,
	ikon,
	className = "",
}: {
	judul?: ReactNode;
	pesan?: ReactNode;
	onCobaLagi?: () => void;
	labelCobaLagi?: string;
	aksi?: ReactNode;
	/** Nama ikon (string) atau komponen; default ikon peringatan. */
	ikon?: IkonProp;
	className?: string;
}) {
	const Ikon = ikon === undefined ? AlertTriangle : resolveIkon(ikon);
	return (
		<div
			role="alert"
			className={`flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3 ${className}`}
		>
			{Ikon ? (
				<Ikon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
			) : null}
			<div className="min-w-0 space-y-1">
				<p className="text-destructive text-sm">{judul}</p>
				{pesan ? (
					<p className="break-words text-muted-foreground text-xs">{pesan}</p>
				) : null}
				{onCobaLagi ? (
					<Button
						size="sm"
						variant="outline"
						className="mt-2"
						onClick={onCobaLagi}
					>
						{labelCobaLagi}
					</Button>
				) : null}
				{aksi ? <div className="mt-2">{aksi}</div> : null}
			</div>
		</div>
	);
}
