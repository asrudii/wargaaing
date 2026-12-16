import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// googleapis pulls in Node core modules (tls, net) that can't be
	// bundled — opt it out so it uses native require at runtime.
	serverExternalPackages: [
		"googleapis",
		"googleapis-common",
		"google-auth-library",
		"gaxios",
		"gcp-metadata",
	],

	// Header keamanan. TIDAK digerbangi env seperti noindex di bawah — ini harus
	// hidup di produksi juga. Aplikasi ini memuat NIK/KK, jadi halaman tidak boleh
	// bisa di-iframe (clickjacking) dan tipe konten tidak boleh ditebak-tebak.
	//
	// ponytail: CSP di bawah masih memakai 'unsafe-inline' untuk script/style
	// karena Next menyisipkan inline bootstrap tanpa nonce. Naikkan ke nonce
	// (`middleware.ts` + `nonce` di layout) kalau mau CSP ketat; jangan hapus
	// 'unsafe-inline' dulu — halaman akan putih.
	async headers() {
		// React dev butuh `eval()`; tanpa 'unsafe-eval' hidrasi GAGAL TOTAL di
		// `next dev` (form jatuh ke submit native, semua halaman tampak mati) —
		// dan itu membuat QA browser atas alur nyata mustahil. Hanya berlaku di
		// development; produksi tetap tanpa eval.
		const scriptSrc =
			process.env.NODE_ENV === "production"
				? "script-src 'self' 'unsafe-inline'"
				: "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
		const keamanan = [
			{ key: "X-Frame-Options", value: "DENY" },
			{ key: "X-Content-Type-Options", value: "nosniff" },
			{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
			{
				key: "Permissions-Policy",
				value: "camera=(), microphone=(), geolocation=(), payment=()",
			},
			{
				key: "Content-Security-Policy",
				value: [
					"default-src 'self'",
					scriptSrc,
					"style-src 'self' 'unsafe-inline'",
					"img-src 'self' data: blob: https:",
					"font-src 'self' data:",
					// API sendiri + Google OAuth (tombol "Masuk dengan Google").
					"connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com",
					"frame-ancestors 'none'",
					"object-src 'none'",
					"base-uri 'self'",
					"form-action 'self' https://accounts.google.com",
				].join("; "),
			},
		];

		// Staging wajib noindex — begitu dia punya domain publik, dia bisa masuk
		// mesin pencari dan bersaing dengan produksi. Password protection bukan
		// opsi (fitur Pro, tidak ada di Hobby), jadi header ini yang dipakai.
		// Digerbangi env: hanya hidup kalau NEXT_PUBLIC_NOINDEX=1, jadi project
		// produksi tidak mungkin kena walau env-nya lupa dikosongkan.
		const noindex =
			process.env.NEXT_PUBLIC_NOINDEX === "1"
				? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
				: [];

		return [{ source: "/:path*", headers: [...keamanan, ...noindex] }];
	},
};

export default nextConfig;
