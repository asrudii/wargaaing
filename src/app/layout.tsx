import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppleSplashLinks } from "@/components/pwa/apple-splash-links";
import { RegisterSW } from "@/components/pwa/register-sw";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "./providers";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

// Branding dari tab pengaturan (superadmin-editable). Static default di
// build; nama custom live setelah revalidate (see generateMetadata below).
export async function generateMetadata(): Promise<Metadata> {
	const { getBranding } = await import("@/lib/branding");
	const b = await getBranding();
	const title = b.tagline ? `${b.name} — ${b.tagline}` : b.name;
	return {
		title,
		description: b.tagline || `Layanan warga ${b.name}`,
		manifest: "/manifest.webmanifest",
		appleWebApp: { capable: true, statusBarStyle: "default", title: b.name },
		icons: {
			icon: b.logoUrl || "/icon-192.png",
			apple: b.logoUrl || "/apple-icon-180.png",
		},
	};
}

export const viewport: Viewport = {
	themeColor: "#02864F",
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
};

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html
			lang="id"
			className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
		>
			<head>
				<AppleSplashLinks />
			</head>
			<body className="min-h-full flex flex-col bg-background">
				{/* Providers DI LUAR Suspense: Splash (fallback) memakai React
				    Query, jadi wajib dirender di dalam QueryClientProvider —
				    kalau tidak, prerender /_not-found crash "No QueryClient set". */}
				<Providers>
					{/*
					 * ⚠️ JANGAN bungkus `{children}` dengan <Suspense> di sini.
					 *
					 * Dulu baris ini `<Suspense fallback={<Splash />}>{children}</Suspense>`,
					 * dengan maksud menutupi `auth()` di root page supaya tidak
					 * tampil putih. Yang terjadi justru sebaliknya: karena hampir
					 * semua halaman di grup `(app)` memakai `usePathname()` di
					 * klien (AppShell, BottomNav, KunciHalaman, …), boundary di
					 * ATAS mereka membuat Next menyelesaikan respons TANPA
					 * konten — server mengirim fallback <Splash/> saja lalu
					 * menutup dokumen, dan perintah `$RC("B:n","S:n")` untuk
					 * menukarnya tidak pernah ikut terkirim. Hasilnya SETIAP
					 * halaman berhenti di "Memuat…" selamanya (laporan Udi
					 * 2026-10-04; terbukti lokal: `/donasi-warga` 22.608 byte
					 * hanya berisi splash, sedangkan `/` 51.522 byte punya tiga
					 * `$RC`, karena `/` tidak di bawah layout ini).
					 *
					 * Kebutuhan "jangan tampil putih" sudah dipenuhi tempat lain
					 * yang lebih tepat:
					 *   - middleware mengalihkan pengguna yang sudah masuk dari
					 *     cookie saja, tanpa menunggu render server;
					 *   - tiap rute punya `loading.tsx` sendiri bila perlu.
					 * Kembalikan `{children}` langsung, tanpa boundary.
					 */}
					{children}
				</Providers>
				<Toaster position="top-center" richColors />
				<RegisterSW />
			</body>
		</html>
	);
}
