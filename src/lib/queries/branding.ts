"use client";

import { useQuery } from "@tanstack/react-query";
import { qk } from "./keys";

export type Branding = { name: string; tagline: string; logoUrl: string };

const FALLBACK: Branding = {
	name: "Dayamekar",
	tagline: "Layanan Wargi Daya Mekar",
	logoUrl: "",
};

/**
 * Client-side branding (app name/tagline/logo) from the global settings.
 * Falls back to build-time defaults while loading or on error, so the UI
 * never flashes an empty brand.
 */
export function useBranding(): Branding {
	const { data } = useQuery<Branding>({
		queryKey: qk.branding(),
		queryFn: async () => {
			const res = await fetch("/api/v1/settings/branding");
			if (!res.ok) throw new Error("gagal");
			const j = await res.json();
			return j.data as Branding;
		},
		staleTime: 5 * 60 * 1000,
	});
	return data ?? FALLBACK;
}
