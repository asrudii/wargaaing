/**
 * Muat `.env` untuk tes.
 *
 * Sebelum ini `vitest.config.ts` tidak punya `setupFiles`, jadi `process.env`
 * di dalam tes kosong — dan modul yang membaca env (registry tenant:
 * SPREADSHEET_ID) melempar "Missing required env var". Tes jalur publik
 * dokumen jadi melihat 404 untuk `?rt=01` yang sah, seolah kode route rusak.
 *
 * Sengaja BUKAN `dotenv` (paket baru, dan aturan repo: jangan tambah
 * dependensi tanpa tanya). Node >= 18 punya `--env-file`, tapi itu perlu
 * diubah di skrip; parser kecil ini cukup untuk bentuk .env repo ini.
 */
import { readFileSync } from "node:fs";

try {
	const isi = readFileSync(new URL("./.env", import.meta.url), "utf8");
	for (const baris of isi.split("\n")) {
		const bersih = baris.trim();
		if (!bersih || bersih.startsWith("#")) continue;
		const pisah = bersih.indexOf("=");
		if (pisah < 0) continue;
		const kunci = bersih.slice(0, pisah).trim();
		let nilai = bersih.slice(pisah + 1).trim();
		// Buang kutip pembungkus bila ada.
		if (
			(nilai.startsWith('"') && nilai.endsWith('"')) ||
			(nilai.startsWith("'") && nilai.endsWith("'"))
		) {
			nilai = nilai.slice(1, -1);
		}
		// Jangan timpa env yang sudah di-set pemanggil (CI/produksi).
		if (!(kunci in process.env)) process.env[kunci] = nilai;
	}
} catch {
	// .env tidak ada (mis. CI): biarkan; tes yang butuh env akan jelas gagal.
}
