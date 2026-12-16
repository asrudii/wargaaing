"use client";

import Image from "next/image";
import { useBranding } from "@/lib/queries/branding";

/**
 * Brand loading screen shown while a server component streams in (Next
 * `loading.tsx` Suspense fallback). Replaces the blank page during the Google
 * Sheets fetch on a cold start.
 */
export function Splash({ label = "Memuat…" }: { label?: string }) {
	const branding = useBranding();
	return (
		<div className="grid min-h-[60svh] place-items-center px-6">
			<div className="flex flex-col items-center gap-4">
				<div className="relative grid size-16 place-items-center">
					{/* Pulsing ring behind the mark, so it reads as "working". */}
					<span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
					<Image
						src={branding.logoUrl || "/logo.png"}
						alt=""
						width={64}
						height={64}
						priority
						className="relative"
					/>
				</div>
				<div className="space-y-1 text-center">
					<p className="font-semibold text-lg tracking-tight">
						{branding.name}
					</p>
					<p className="text-muted-foreground text-sm">{label}</p>
				</div>
			</div>
		</div>
	);
}
