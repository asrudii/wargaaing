"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Kunci penyimpanan draft yang dipisah per scope (akun).
 *
 * Draft memuat PII warga (NIK/KK). Dengan kunci GLOBAL, perangkat yang dipakai
 * bergantian membuat pengguna berikutnya melihat draft pengguna sebelumnya.
 * Kunci ini memisahkannya. Scope `undefined`/`""` = perilaku lama (jalur publik
 * yang memang tidak punya akun) — supaya pemanggil lama tidak berubah diam-diam.
 *
 * ⚠️ Draft ada di localStorage, jadi ia TIDAK ikut terhapus oleh muat ulang
 * dokumen. Memisahkan kunci adalah satu-satunya cara menutupnya.
 */
export function kunciDraft(dasar: string, scope?: string | null): string {
	return scope ? `${dasar}@${scope}` : dasar;
}

/**
 * Debounced draft auto-save to localStorage (§7.3, constraint C4: the
 * connection will drop mid-form). Pure client persistence — no network.
 *
 * Returns [draft, setDraft, clear, loaded]. `clear` wipes the stored draft after
 * a successful submit so a stale draft never resurrects saved data. `loaded`
 * flips true once hydration has run: callers that copy the draft into another
 * store (e.g. react-hook-form `reset`) must wait for it, because hydration
 * happens in an effect and the first render still holds `initial`.
 *
 * ponytail: localStorage only (per-device, per-browser). add cross-device
 * draft when warga self-service needs to resume on another phone.
 */
export function useDraft<T>(
	key: string,
	initial: T,
	delayMs = 800,
): [T, (v: T) => void, () => void, boolean] {
	const [draft, setDraft] = useState<T>(initial);
	const [loaded, setLoaded] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Hydrate once on mount (client-only; guards SSR + malformed JSON). Not done
	// in a useState initializer on purpose: the server renders with `initial`, so
	// reading storage during the first render would cause a hydration mismatch.
	useEffect(() => {
		if (typeof window === "undefined") return;
		try {
			const raw = window.localStorage.getItem(key);
			if (raw) setDraft(JSON.parse(raw) as T);
		} catch {
			// Corrupt draft — ignore and start fresh.
		}
		setLoaded(true);
	}, [key]);

	// Debounced persist on every change after hydration.
	useEffect(() => {
		if (!loaded || typeof window === "undefined") return;
		if (timer.current) clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			try {
				window.localStorage.setItem(key, JSON.stringify(draft));
			} catch {
				// Quota / private mode — draft save is best-effort.
			}
		}, delayMs);
		return () => {
			if (timer.current) clearTimeout(timer.current);
		};
	}, [draft, key, delayMs, loaded]);

	function clear() {
		if (typeof window !== "undefined") window.localStorage.removeItem(key);
	}

	return [draft, setDraft, clear, loaded];
}
