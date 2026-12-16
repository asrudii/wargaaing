/**
 * Notifikasi dorong ke grup pengurus lewat Telegram Bot API.
 *
 * Kenapa Telegram: gratis, tanpa verifikasi bisnis, dan cukup `fetch` biasa —
 * tanpa SDK. WhatsApp butuh Business API berbayar + review nomor.
 *
 * MATI KALAU TIDAK DIKONFIGURASI. Tanpa TELEGRAM_BOT_TOKEN +
 * TELEGRAM_CHAT_ID fungsi ini diam dan mengembalikan "nonaktif" — build,
 * test, dan produksi tetap jalan tanpa env ini.
 *
 * ponytail: satu tujuan (grup pengurus), tanpa antre/retry. Warga tidak dapat
 * push karena tidak punya chat id. Naik ke tabel `langganan_notifikasi` +
 * retry kalau nanti warga mau ditowel juga.
 */

import { env } from "@/lib/config";

const API = "https://api.telegram.org";

export type HasilKirim =
	| { status: "terkirim" }
	| { status: "nonaktif" }
	| { status: "gagal"; alasan: string };

/** Escape MarkdownV2 Telegram. Karakter ini bikin 400 kalau dibiarkan. */
export function escapeMd(s: string): string {
	return s.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, (c) => `\\${c}`);
}

/**
 * Escape untuk isi code span (di antara backtick). Telegram HANYA mengenali
 * `\` dan backtick di dalam entity code — memakai escapeMd di sini membuat
 * backslash-nya tampil literal ("SRT\-AB12CD" alih-alih "SRT-AB12CD").
 */
export function escapeCode(s: string): string {
	return s.replace(/[`\\]/g, (c) => `\\${c}`);
}

/**
 * Kirim satu pesan. Tidak pernah melempar: pemanggilnya adalah alur kerja
 * warga/pengurus, dan gagal kirim notifikasi tidak boleh menggagalkan
 * permohonan surat atau aduan yang sudah tersimpan.
 *
 * `TELEGRAM_API_BASE` hanya untuk menguji jalur ini terhadap server tiruan;
 * produksi tidak perlu mengisinya.
 */
export async function kirimTelegram(
	teks: string,
	opts: { apiBase?: string; timeoutMs?: number } = {},
): Promise<HasilKirim> {
	const token = env.telegramBotToken();
	const chatId = env.telegramChatId();
	if (!token || !chatId) return { status: "nonaktif" };

	const base =
		opts.apiBase ??
		process.env.TELEGRAM_API_BASE?.trim().replace(/\/$/, "") ??
		API;

	const ctl = new AbortController();
	const t = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 8_000);
	try {
		const res = await fetch(`${base}/bot${token}/sendMessage`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				chat_id: chatId,
				text: teks,
				parse_mode: "MarkdownV2",
				disable_web_page_preview: true,
			}),
			signal: ctl.signal,
		});
		if (!res.ok) {
			// Body Telegram menjelaskan sebabnya (token salah, bot belum di grup).
			const body = await res.text().catch(() => "");
			return {
				status: "gagal",
				alasan: `HTTP ${res.status} ${body.slice(0, 200)}`,
			};
		}
		return { status: "terkirim" };
	} catch (e) {
		return {
			status: "gagal",
			alasan: e instanceof Error ? e.message : "unknown",
		};
	} finally {
		clearTimeout(t);
	}
}
