import {
	BookOpen,
	ClipboardCheck,
	FileStack,
	FileText,
	HandHeart,
	ListChecks,
	MessageSquareWarning,
} from "lucide-react";

/**
 * Layanan yang bisa dipakai tanpa akun. Satu daftar dipakai tiga tempat: kartu
 * di beranda, tautan navbar publik, dan tautan pintas di kaki halaman panduan —
 * supaya tidak ada salinan yang ketinggalan saat daftarnya berubah.
 *
 * Yang berpagar login (ajukan surat, dashboard) sengaja TIDAK di sini: di
 * halaman publik ia cuma tampak seperti fitur padahal ujungnya tembok login.
 */
export const LAYANAN_PUBLIK = [
	{
		href: "/donasi-publik",
		label: "Donasi Warga",
		nav: "Donasi",
		desc: "Bersumbang untuk kegiatan RT tanpa perlu punya akun.",
		icon: HandHeart,
		tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
	},
	{
		href: "/daftar-kk",
		label: "Daftar Data Keluarga",
		nav: "Daftar KK",
		desc: "Isi data KK baru tanpa perlu akun.",
		icon: FileText,
		tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
	},
	{
		href: "/cek-kk",
		label: "Cek Status KK",
		nav: "Cek KK",
		desc: "Lihat apakah data keluargamu sudah diverifikasi.",
		icon: ClipboardCheck,
		tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
	},
	{
		href: "/pengaduan",
		label: "Kirim Aduan",
		nav: "Kirim Aduan",
		desc: "Laporkan masalah lingkungan ke pengurus RT.",
		icon: MessageSquareWarning,
		tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
	},
	{
		href: "/cek-aduan",
		label: "Cek Status Aduan",
		nav: "Cek Aduan",
		desc: "Lacak tindak lanjut aduan pakai nomor tiket.",
		icon: ListChecks,
		tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
	},
	{
		href: "/panduan",
		label: "Panduan Penggunaan",
		nav: "Panduan",
		desc: "Cara memakai aplikasi untuk warga & pengurus.",
		icon: BookOpen,
		tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
	},
	{
		href: "/dokumen-publik",
		label: "Unduh Dokumen Publik",
		nav: "Dokumen Publik",
		desc: "Unduh berkas yang dibuka pengurus RT untuk umum.",
		icon: FileStack,
		tone: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
	},
] as const;
