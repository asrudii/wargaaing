import { NextResponse } from "next/server";
import {
	TenantTidakDikenal,
	TenantWajibDipilih,
	withPublicTenant,
} from "@/lib/tenant/resolve";

/**
 * Pembungkus route publik: menentukan RT dari `?rt=` lalu menjalankan handler
 * di dalam konteks tenant itu.
 *
 * Route publik tak punya sesi, jadi RT HARUS datang dari request. Menebak =
 * data warga masuk ke spreadsheet RT lain tanpa error — itu jenis kesalahan
 * yang tak terlihat sampai ada yang mengeluh datanya hilang. Karena itu kalau
 * registry berisi dan `?rt=` kosong, jawabannya 422, bukan tenant default.
 */
export async function publicRoute(
	req: Request,
	handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
	try {
		return await withPublicTenant(req, handler);
	} catch (e) {
		if (e instanceof TenantWajibDipilih) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "RT_WAJIB_DIPILIH", message: e.message },
				},
				{ status: 422 },
			);
		}
		if (e instanceof TenantTidakDikenal) {
			return NextResponse.json(
				{ data: null, error: { code: "RT_TIDAK_DIKENAL", message: e.message } },
				{ status: 404 },
			);
		}
		throw e;
	}
}

/**
 * Jalur baca publik untuk data SHARED lintas RT (dokumen).
 *
 * Kenapa terpisah dari `publicRoute`: pagar di atas sengaja menolak permintaan
 * tanpa `?rt=` (422) supaya route publik yang MENULIS tidak pernah menebak RT —
 * salah tebak berarti data warga masuk ke spreadsheet RT lain tanpa error.
 * Untuk data yang memang dibaca bersama, tebakan itu tidak berisiko, dan
 * memaksa tamu memilih RT justru "filter per RT" yang Udi minta dibuang
 * (2026-09-28: "itu dokumen shared dokumen... jadi tidak usah ada filter per
 * RT").
 *
 * Karena itu handler di sini dijalankan TANPA konteks tenant sama sekali —
 * bukan dengan tenant tebakan. Kalau `?rt=` disebut, konteksnya tetap dipasang
 * (kredensial spreadsheet eksplisit), tapi ketiadaannya BUKAN galat.
 * `TenantTidakDikenal` tetap diterjemahkan jadi 404 supaya slug salah tidak
 * diam-diam menampilkan hasil yang menyesatkan.
 */
export async function publicRouteLintasRt(
	handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
	try {
		return await handler();
	} catch (e) {
		if (e instanceof TenantTidakDikenal) {
			return NextResponse.json(
				{ data: null, error: { code: "RT_TIDAK_DIKENAL", message: e.message } },
				{ status: 404 },
			);
		}
		// Sama seperti `publicRoute`: kalau handler-nya sendiri memilih RT dan
		// tidak menemukannya, itu tetap galat pemanggil — bukan diam-diam
		// dilanjutkan.
		if (e instanceof TenantWajibDipilih) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "RT_WAJIB_DIPILIH", message: e.message },
				},
				{ status: 422 },
			);
		}
		throw e;
	}
}
