/**
 * Bus perubahan RT terpilih (superadmin) — sisi publish + subscribe.
 *
 * Masalah yang diselesaikan:
 * 1. Cross-tab: superadmin buka 2 tab, ganti RT di tab 1 → tab 2 harus ikut.
 * 2. Race same-tab (bug produksi 11 Sep): BroadcastChannel postMessage
 *    delivered ASYNC dan urutan antar-instance listener tidak dijamin.
 *    `invalidateQueries()` (providers) bisa jalan sebelum handler `_rtCache`
 *    (client.ts) → refetch dashboard membaca ?rt= LAMA → angka tile tetap
 *    RT sebelumnya sampai refresh manual.
 *
 * Transport:
 * - window CustomEvent (primer, same-tab): SYNC — dispatchEvent menjalankan
 *   SEMUA listener tab ini sampai selesai sebelum announceRtChange kembali.
 *   _rtCache (client.ts, listener pertama) pasti terset sebelum refetch
 *   yang dipicu listener lain (providers invalidateQueries) membacanya.
 * - BroadcastChannel (cross-tab): menjangkau tab lain. Instance listener di
 *   tab ASAL juga menerima echo pesan sendiri — didedupe lewat `id`.
 * - Tanpa BroadcastChannel (browser lama / jsdom): cukup window event.
 *
 * SSR-safe: di server semua jadi no-op.
 */

const EVENT = "ert:rt-changed";
const CHANNEL = "ert-rt-changed";

type Detail = { rt: string; id: string };

let publisher: BroadcastChannel | null | undefined;

function getPublisher(): BroadcastChannel | null {
	if (typeof window === "undefined") return null;
	if (publisher !== undefined) return publisher;
	publisher =
		typeof BroadcastChannel !== "undefined"
			? new BroadcastChannel(CHANNEL)
			: null;
	return publisher;
}

/** Id unik per announce — dipakai dedupe window event vs echo channel. */
function newId(): string {
	return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/** Umumkan perubahan RT: tab ini (sync) + tab lain (async). */
export function announceRtChange(rt: string): void {
	if (typeof window === "undefined") return;
	const id = newId();
	// Same-tab dulu — sinkron, menjamin _rtCache tersedia sebelum refetch.
	window.dispatchEvent(new CustomEvent<Detail>(EVENT, { detail: { rt, id } }));
	// Cross-tab. Tab asal menerima echo di instance listener-nya sendiri;
	// handler tetap sekali karena id sama sudah tercatat.
	getPublisher()?.postMessage({ rt, id } satisfies Detail);
}

/**
 * Dengarkan perubahan RT (tab ini + tab lain). Kembalikan cleanup.
 * Aman dipanggil di server — tidak memasang apa pun.
 */
export function onRtChange(handler: (rt: string) => void): () => void {
	if (typeof window === "undefined") return () => {};

	// Same-tab menerima window event (sync) lalu echo channel (async) dengan
	// id SAMA — handler harus jalan tepat sekali. Cross-tab hanya channel.
	const seen = new Set<string>();
	const call = (d: Detail | undefined) => {
		if (!d || seen.has(d.id)) return;
		seen.add(d.id);
		// ponytail: reset kasar saat membesar; id tak pernah dipakai ulang,
		// jadi reset tidak bisa memicu dobel.
		if (seen.size > 100) seen.clear();
		handler(d.rt);
	};

	const onWin = (e: Event) => call((e as CustomEvent<Detail>).detail);
	window.addEventListener(EVENT, onWin);

	let ch: BroadcastChannel | null = null;
	let onMsg: ((e: MessageEvent) => void) | null = null;
	if (typeof BroadcastChannel !== "undefined") {
		ch = new BroadcastChannel(CHANNEL);
		onMsg = (e: MessageEvent) => call(e.data as Detail | undefined);
		ch.addEventListener("message", onMsg);
	}
	return () => {
		window.removeEventListener(EVENT, onWin);
		if (ch) {
			if (onMsg) ch.removeEventListener("message", onMsg);
			ch.close();
		}
	};
}
