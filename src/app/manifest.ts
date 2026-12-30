import type { MetadataRoute } from "next";

/** PWA manifest (Next app-router native). Warga install ke home screen HP. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
	const { getBranding } = await import("@/lib/branding");
	const b = await getBranding();
	const fullName = b.tagline ? `${b.name} — ${b.tagline}` : b.name;
	return {
		name: fullName,
		short_name: b.name,
		description: b.tagline || `Layanan warga ${b.name}`,
		start_url: "/",
		display: "standalone",
		background_color: "#ffffff",
		theme_color: "#02864F",
		lang: "id",
		orientation: "portrait",
		icons: b.logoUrl
			? [{ src: b.logoUrl, sizes: "192x192 512x512", type: "image/png" }]
			: [
					{ src: "/icon-192.png", sizes: "192x192", type: "image/png" },
					{ src: "/icon-512.png", sizes: "512x512", type: "image/png" },
					{
						src: "/icon-maskable-512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "maskable",
					},
				],
	};
}
