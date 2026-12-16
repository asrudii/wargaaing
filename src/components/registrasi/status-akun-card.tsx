"use client";

import { useMutation } from "@tanstack/react-query";
import {
	CheckCircle2,
	Clock,
	Loader2,
	RefreshCw,
	ShieldOff,
	ShieldX,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useKlaimSaya } from "@/lib/queries/registrasi";
import { cn, maskNik } from "@/lib/utils";

/**
 * Bentuk data yang DILUKIS kartu. NIK sudah disamarkan DI SERVER sebelum
 * menyeberang sebagai prop: nilai mentah dari server component ikut terserial-
 * kan ke payload RSC (terbaca di HTML), jadi 16 digit utuh tidak boleh masuk
 * sini sama sekali — bukan sekadar di-mask di JSX.
 */
export type RingkasanKlaim = {
	status: string;
	id_rt: string;
	nama: string;
	no_kk: string;
	nikMask: string;
	no_hp: string;
	lengkap: boolean;
};

/** NIK di-mask lewat util bersama: penyamaran harus bisa jalan di server. */

const nada = {
	pending: {
		icon: Clock,
		chip: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
		judul: "Akun kamu belum diverifikasi",
		pesan:
			"Pendaftaranmu sudah masuk. Ketua RT perlu memastikan dulu kamu warga di sana. Begitu disetujui, halaman ini otomatis berubah jadi dashboard penuh — kamu tidak perlu keluar akun.",
	},
	ditolak: {
		icon: ShieldX,
		chip: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
		judul: "Pendaftaran akun kamu ditolak",
		pesan:
			"Pengurus RT belum bisa menyetujui pendaftaran ini. Kalau menurutmu ini keliru, hubungi pengurus RT setempat.",
	},
	// Dibekukan pengurus RT — bukan pendaftar yang ditolak. Jangan pakai nada
	// `ditolak` di sini: "pendaftaranmu ditolak" menyuruh orang daftar ulang,
	// padahal akunnya cuma dibekukan dan bisa diaktifkan lagi.
	nonaktif: {
		icon: ShieldOff,
		chip: "bg-slate-500/15 text-slate-600 dark:text-slate-400",
		judul: "Akun kamu dinonaktifkan",
		pesan:
			"Akses akunmu sedang dibekukan oleh pengurus RT. Hubungi pengurus RT setempat untuk mengaktifkannya lagi.",
	},
} as const;

/** Tiga keadaan kartu ini; `aktif` tak pernah sampai sini (lihat halaman). */
type NadaKey = keyof typeof nada;

/**
 * Kartu status untuk akun yang belum disetujui, ditampilkan DI DALAM dashboard
 * (sidebar tetap ada, menu terkunci) — bukan layar penuh terpisah.
 *
 * Alasannya sederhana: warga baru tidak lagi dipaksa keluar akun untuk tahu
 * keputusannya. `auth()` membaca ulang status dari Sheets tiap request, jadi
 * tombol "Cek status" + `router.refresh()` sudah cukup membuka dashboard penuh
 * setelah pengurus menyetujui — tanpa polling dan tanpa logout.
 */
export function StatusAkunCard({
	email,
	ringkasan,
	signOutAction,
}: {
	email: string;
	/** Snapshot dari server, sudah tersamarkan. Lihat catatan di bawah. */
	ringkasan: RingkasanKlaim;
	/** Server action signOut — masih dipakai baris "Keluar" di bawah kartu. */
	signOutAction: () => Promise<void>;
}) {
	const router = useRouter();
	// Data dari server hanya untuk lukisan pertama (SSR). Nilai segar diambil
	// lewat query setelah "Perbaiki data" disimpan — tapi yang dilukis TIDAK
	// pernah memakai nilai mentah dari server, lihat `RingkasanKlaim`.
	const { data: segar } = useKlaimSaya();
	const data = segar
		? {
				status: segar.status,
				id_rt: segar.id_rt,
				nama: segar.nama,
				no_kk: segar.no_kk,
				nikMask: maskNik(segar.nik),
				no_hp: segar.no_hp,
				lengkap: !!(segar.id_rt && segar.nama.trim()),
			}
		: ringkasan;

	const status: NadaKey =
		data.status === "ditolak" || data.status === "nonaktif"
			? data.status
			: "pending";
	const n = nada[status];
	const lengkap = data.lengkap;

	const cek = useMutation({
		mutationFn: async () => {
			const res = await fetch("/api/v1/registrasi/klaim", {
				cache: "no-store",
			});
			if (!res.ok) throw new Error("gagal");
			const j = (await res.json()).data as { status: string };
			return j.status;
		},
		onSuccess: (s) => {
			if (s === "aktif") {
				toast.success("Akun kamu sudah disetujui. Selamat datang!");
				router.refresh();
				return;
			}
			toast.info(
				s === "ditolak"
					? "Pendaftaranmu ditolak pengurus."
					: s === "nonaktif"
						? "Akunmu dinonaktifkan pengurus RT."
						: "Masih menunggu persetujuan pengurus RT.",
			);
			router.refresh();
		},
		onError: () => toast.error("Gagal memeriksa status. Coba lagi."),
	});

	// Tidak ada spinner di sini: `ringkasan` selalu terisi dari server, jadi
	// kartu (satu-satunya isi dashboard akun menunggu) langsung terbaca.

	return (
		<div className="mx-auto max-w-2xl space-y-4">
			<section
				aria-live="polite"
				className={cn(
					"rounded-xl border p-5",
					status === "ditolak"
						? "border-rose-500/40"
						: status === "nonaktif"
							? "border-slate-500/40"
							: "border-amber-500/40",
				)}
			>
				<div className="flex items-start gap-3.5">
					<span
						className={cn(
							"grid size-11 shrink-0 place-items-center rounded-lg",
							n.chip,
						)}
					>
						<n.icon className="size-5" />
					</span>
					<div className="min-w-0 flex-1 space-y-1.5">
						<h1 className="font-semibold text-lg">{n.judul}</h1>
						<p className="text-muted-foreground text-sm">{n.pesan}</p>
					</div>
				</div>

				<dl className="mt-4 grid gap-x-4 gap-y-2 border-t pt-4 text-sm sm:grid-cols-[9rem_1fr]">
					<dt className="text-muted-foreground">RT tujuan</dt>
					<dd className="font-medium">{data.id_rt || "Belum dipilih"}</dd>
					<dt className="text-muted-foreground">Nama</dt>
					<dd className="font-medium">{data.nama || "Belum diisi"}</dd>
					<dt className="text-muted-foreground">No. KK</dt>
					<dd className="font-mono">{data.no_kk || "Belum diisi"}</dd>
					<dt className="text-muted-foreground">NIK</dt>
					<dd className="font-mono">{data.nikMask || "Belum diisi"}</dd>
					<dt className="text-muted-foreground">No. HP</dt>
					<dd className="font-mono">{data.no_hp || "Belum diisi"}</dd>
				</dl>

				<div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
					{status === "pending" ? (
						<Button onClick={() => cek.mutate()} disabled={cek.isPending}>
							{cek.isPending ? (
								<Loader2 className="size-4 animate-spin" />
							) : (
								<RefreshCw className="size-4" />
							)}
							Cek status
						</Button>
					) : null}
					{lengkap ? (
						<Button asChild variant="outline">
							<Link href="/lengkapi">Perbaiki data</Link>
						</Button>
					) : null}
				</div>
			</section>

			{/* Tak ada form klaim di kartu ini: kasus "belum lengkap" kini tak
			    pernah sampai ke dashboard — layout memantulkannya ke /lengkapi.
			    Menyimpan form di sini berarti dua pintu isi data. */}

			<p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-muted-foreground text-xs">
				<CheckCircle2 className="size-3.5" />
				Masuk sebagai {email}
				<form action={signOutAction}>
					<button
						type="submit"
						className="text-primary underline underline-offset-4"
					>
						Keluar
					</button>
				</form>
			</p>
		</div>
	);
}
