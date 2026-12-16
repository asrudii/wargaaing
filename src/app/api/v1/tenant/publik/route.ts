import { NextResponse } from "next/server";
import { listTenants } from "@/lib/tenant/registry";

export const runtime = "nodejs";

/**
 * GET /api/v1/tenant/publik — daftar RT yang boleh diketahui TANPA akun.
 *
 * Kenapa ada (Udi 2026-09-28): halaman `/dokumen-publik` butuh `?rt=<slug>`,
 * tapi tamu tidak punya cara tahu slug itu — jadi halaman publik selalu kosong
 * dan berkas yang sudah ditandai publik terlihat "tidak muncul".
 *
 * PRIVASI: jawabannya HANYA identitas wilayah. Tidak ada daftar warga, jumlah
 * KK, kuota, maupun `spreadsheetId`. Endpoint ini di luar pagar sesi, jadi
 * setiap field baru di sini otomatis terbuka untuk umum — jangan tambahkan
 * apa pun yang tidak boleh dilihat siapa saja.
 *
 * Cache: `s-maxage` dipasang supaya CDN Vercel melayani sebagian besar
 * permintaan dan registry tidak dibaca Sheet tiap kunjungan (kuota baca Sheet
 * hanya 60/menit).
 */
export async function GET() {
	try {
		const semua = await listTenants();
		const rt = semua
			.map((t) => ({
				idRt: t.idRt,
				namaRt: t.namaRt,
				rw: t.rw,
				kelurahan: t.kelurahan,
			}))
			// Urut stabil supaya pemilih tidak berkedip urutannya antar-render.
			.sort((a, b) => a.idRt.localeCompare(b.idRt));

		return NextResponse.json(
			{ data: { rt }, error: null },
			{
				headers: {
					"cache-control": "public, s-maxage=600, stale-while-revalidate=3600",
				},
			},
		);
	} catch {
		// Registry kosong/tab belum ada = mode satu RT. Jangan bikin halaman
		// publik mati total; balas daftar kosong dan biarkan halaman memakai
		// jalur "tanpa ?rt=" yang tetap benar.
		return NextResponse.json(
			{ data: { rt: [] }, error: null },
			{ headers: { "cache-control": "public, s-maxage=60" } },
		);
	}
}
