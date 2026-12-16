"use client";

import { withRtParam } from "@/lib/api/client";

/**
 * Offline submit queue for KK forms. When a submit fails because the HP is
 * offline, the payload is parked in localStorage and re-sent automatically
 * once connectivity returns (flushed on `online` + on app load).
 *
 * localStorage (not IndexedDB/Background Sync) on purpose: works on iOS Safari
 * too, which has no Background Sync. Queue is small (a few KK), so this is fine.
 * ponytail: no dedupe key on the server — a double-flush race could create two
 * rows. Guarded by a single-flight lock here; add an idempotency key server-side
 * when volume grows.
 *
 * ⚠️ TENANT DIKUNCI DI SINI (bug 17 Okt — "KK bisa masuk ke RT yang salah")
 * -----------------------------------------------------------------------
 * Dulu yang diantre hanya `endpoint` POLOS, padahal URL yang benar sudah
 * dihitung saat submit lewat `withRt(endpoint, activeRt)` — dan hasilnya cuma
 * dipakai untuk percobaan PERTAMA. Jadi saat flush, `?rt=` sudah hilang dan
 * server mengambil tenant dari SESI YANG SEDANG LOGIN:
 *
 *   pengurus RT 01 submit KK saat offline -> antre  [tanpa ?rt=]
 *     -> logout, pengurus RT 02 login
 *     -> aplikasi dibuka -> flush() -> POST memakai sesi RT 02
 *     -> KK milik RT 01 tertulis di RT 02        ← SALAH TENANT
 *
 * Karena itu `rt` kini parameter WAJIB `enqueueSubmit`, dan URL-nya di-pin
 * DI SINI — bukan di pemanggil — supaya tidak bisa terlupakan. Dengan URL
 * ter-pin, data hanya bisa mendarat di tenant asalnya; kalau sesi yang sedang
 * login tidak berhak, server menolak (401/403) dan item DITAHAN sampai
 * pemiliknya kembali (lihat `flushQueue`).
 */
const KEY = "erte:offline-queue:v1";

export type QueuedSubmit = {
	id: string;
	/** URL SUDAH ter-pin tenant (`?rt=…` / `?rw=…`) pada saat diantre. */
	endpoint: string;
	/** Tenant asal antrean. "" = jalur publik. */
	rt: string;
	payload: unknown;
	label: string; // e.g. "KK 3204..." for the notification
	createdAt: number;
};

function read(): QueuedSubmit[] {
	try {
		const raw = localStorage.getItem(KEY);
		return raw ? (JSON.parse(raw) as QueuedSubmit[]) : [];
	} catch {
		return [];
	}
}

function write(items: QueuedSubmit[]) {
	localStorage.setItem(KEY, JSON.stringify(items));
}

export function enqueueSubmit(item: {
	endpoint: string;
	/** Tenant asal submit. WAJIB — lihat catatan di atas. */
	rt: string;
	payload: unknown;
	label: string;
}) {
	const items = read();
	items.push({
		id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
		// Pin di sini: satu-satunya tempat yang tidak bisa dilewati pemanggil.
		endpoint: withRtParam(item.endpoint, item.rt),
		rt: item.rt,
		payload: item.payload,
		label: item.label,
		createdAt: Date.now(),
	});
	write(items);
}

export function queueCount(): number {
	return read().length;
}

export type HasilFlush = {
	/** Label yang benar-benar terkirim (2xx). */
	terkirim: string[];
	/** Label yang DITOLAK data-nya (4xx selain auth) — perlu diketik ulang. */
	ditolak: string[];
};

let flushing = false;

/** Kode "kamu tidak berhak" — bukan salah datanya. */
function bukanPemilik(status: number): boolean {
	return status === 401 || status === 403;
}

/**
 * Kirim semua antrean. Yang gagal DITAHAN untuk percobaan berikutnya.
 *
 * Pembagian hasil:
 *   2xx             -> terkirim, dibuang dari antrean
 *   401 / 403       -> DITAHAN. Bukan salah datanya: sesi yang sedang login
 *                      memang bukan pemilik tenant di URL itu. Akan terkirim
 *                      begitu pemiliknya kembali. Dulu item seperti ini
 *                      DIBUANG diam-diam = data hilang tanpa jejak.
 *   400 / 409 / 422 -> data memang tidak sah: dibuang, TAPI dilaporkan supaya
 *                      pengguna tahu ada yang perlu diisi ulang.
 *   5xx / lempar    -> DITAHAN, coba lagi nanti.
 */
export async function flushQueue(): Promise<HasilFlush> {
	const kosong: HasilFlush = { terkirim: [], ditolak: [] };
	if (flushing || (typeof navigator !== "undefined" && !navigator.onLine))
		return kosong;

	flushing = true;
	const terkirim: string[] = [];
	const ditolak: string[] = [];
	try {
		let items = read();
		for (const item of [...items]) {
			try {
				const res = await fetch(item.endpoint, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(item.payload),
				});
				if (res.ok) {
					items = items.filter((x) => x.id !== item.id);
					write(items);
					terkirim.push(item.label);
					continue;
				}
				// Sesi bukan pemilik tenant ini -> TAHAN, jangan buang.
				if (bukanPemilik(res.status)) continue;
				// 4xx lain = data tidak sah. Buang, tapi jangan diam-diam.
				if (res.status >= 400 && res.status < 500) {
					items = items.filter((x) => x.id !== item.id);
					write(items);
					ditolak.push(item.label);
				}
				// 5xx: tahan untuk percobaan berikutnya.
			} catch {
				// Network died mid-flush — stop, retry later.
				break;
			}
		}
	} finally {
		flushing = false;
	}
	return { terkirim, ditolak };
}
