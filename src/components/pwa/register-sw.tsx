"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { flushQueue } from "@/lib/offline-queue";

/**
 * Registers the PWA service worker and drives the offline submit queue:
 * flush on load and whenever the network comes back, toasting what got sent.
 */
export function RegisterSW() {
	useEffect(() => {
		if ("serviceWorker" in navigator) {
			// useEffect runs after hydration, so the window "load" event has
			// usually already fired — register immediately in that case, else
			// wait for load to avoid contending with initial page resources.
			const register = () =>
				navigator.serviceWorker.register("/sw.js").catch(() => {});
			if (document.readyState === "complete") register();
			else window.addEventListener("load", register, { once: true });

			// When a NEW worker takes control (e.g. the erte-v1→v2 upgrade that
			// stopped caching navigation HTML), reload once so the page is served
			// by the fresh worker instead of a stale cached shell. The guard stops
			// a reload loop; the `controller` check skips the very first install
			// (no prior controller = nothing stale to replace).
			let reloaded = false;
			if (navigator.serviceWorker.controller) {
				navigator.serviceWorker.addEventListener("controllerchange", () => {
					if (reloaded) return;
					reloaded = true;
					window.location.reload();
				});
			}
		}

		async function flush() {
			const { terkirim, ditolak } = await flushQueue();
			if (terkirim.length === 1) {
				toast.success(`Data offline terkirim: ${terkirim[0]}`);
			} else if (terkirim.length > 1) {
				toast.success(`${terkirim.length} data offline berhasil terkirim.`);
			}
			// Data yang DITOLAK server dulu dibuang tanpa pesan = hilang tanpa
			// jejak. Sekarang diberitahukan supaya bisa diisi ulang.
			if (ditolak.length === 1) {
				toast.error(
					`Data offline ditolak server: ${ditolak[0]} — perlu diisi ulang.`,
				);
			} else if (ditolak.length > 1) {
				toast.error(
					`${ditolak.length} data offline ditolak server — perlu diisi ulang.`,
				);
			}
		}

		flush();
		window.addEventListener("online", flush);
		return () => window.removeEventListener("online", flush);
	}, []);
	return null;
}
