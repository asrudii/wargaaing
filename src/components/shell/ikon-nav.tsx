"use client";

import {
	BookOpen,
	Building,
	FileSignature,
	FileStack,
	HeartHandshake,
	Inbox,
	Landmark,
	LayoutDashboard,
	MessageSquareWarning,
	ShieldCheck,
	UserCheck,
	Users,
	UsersRound,
	Wallet,
} from "lucide-react";
import type { NavIconName } from "@/components/shell/nav-items";

/**
 * Pemetaan nama ikon → komponen lucide, HANYA di sisi klien.
 *
 * `NavItem.icon` adalah string (`"dashboard"`, `"surat"`, …) supaya model nav
 * di `nav-items.ts` bisa dibaca Server Component tanpa ikut membawa FUNGSI.
 * Komponen React adalah fungsi, dan fungsi tidak boleh menyeberang batas
 * server→client: React melempar "Functions cannot be passed directly to Client
 * Components" (React #441) — di produksi jadi digest 3472734815, halaman gagal
 * total, Splash "Memuat…" tak pernah hilang, form login tak ter-hydrate.
 *
 * Peta ini tinggal di file ber-"use client" supaya impor lucide ikut ke bundel
 * klien saja, bukan terkirim sebagai prop.
 */
export const IKON_NAV: Record<NavIconName, React.ElementType> = {
	dashboard: LayoutDashboard,
	surat: FileSignature,
	suratAntrean: Inbox,
	keluarga: UsersRound,
	warga: Users,
	aduan: MessageSquareWarning,
	kas: Wallet,
	kasrw: Landmark,
	donasi: HeartHandshake,
	pendaftar: UserCheck,
	dokumen: FileStack,
	akun: ShieldCheck,
	rt: Building,
	panduan: BookOpen,
};

/** Render satu ikon nav berdasarkan namanya. Aman untuk prop lintas batas. */
export function IkonNav({
	nama,
	className,
}: {
	nama: NavIconName;
	className?: string;
}) {
	const Icon = IKON_NAV[nama] ?? LayoutDashboard;
	return <Icon className={className} />;
}
