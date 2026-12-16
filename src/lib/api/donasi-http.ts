import { NextResponse } from "next/server";
import {
	DonasiDitutupError,
	DonasiKonflikError,
	DonasiNotFoundError,
	KontribusiNotFoundError,
	KontribusiStatusError,
	KontribusiSudahStornoError,
	KontribusiVerifikatorSendiriError,
} from "@/lib/services/donasi";
import { AggregateModeError } from "@/lib/tenant/active";

/**
 * Pemetaan error domain donasi → respons HTTP, ditulis SEKALI untuk empat route
 * (daftar/create, satu/ubah, kontribusi, aksi kontribusi).
 *
 * Aturan status yang disengaja:
 *  - 404 untuk "tidak ditemukan ATAU bukan milik RT ini". Kegiatan RT lain tidak
 *    perlu diketahui keberadaannya oleh warga RT ini (§6.4).
 *  - 409 untuk konflik versi (optimistic lock) dan untuk aksi yang sudah pernah
 *    dilakukan (storno dobel) — dua-duanya "keadaan sudah berubah, muat ulang".
 *  - 422 untuk aturan bisnis: donasi ditutup, status tidak bisa diubah, atau
 *    pengurus mencoba memverifikasi kontribusinya sendiri.
 */
export function balasErrorDonasi(e: unknown, konteks: string): NextResponse {
	if (e instanceof AggregateModeError) {
		// Superadmin mode "Semua RT" tidak punya satu buku donasi. Donasi lintas RT
		// belum dibuka di fase 1 (§9.3): uang donasi terpisah per RT, dan ringkasan
		// gabungan justru menyembunyikan pemisahan itu.
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_HARUS_DIPILIH",
					message: "Pilih RT spesifik untuk melihat atau mengelola donasi.",
				},
			},
			{ status: 422 },
		);
	}
	if (
		e instanceof DonasiNotFoundError ||
		e instanceof KontribusiNotFoundError
	) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND", message: e.message } },
			{ status: 404 },
		);
	}
	if (e instanceof DonasiKonflikError) {
		return NextResponse.json(
			{ data: null, error: { code: "CONFLICT", message: e.message } },
			{ status: 409 },
		);
	}
	if (e instanceof KontribusiSudahStornoError) {
		return NextResponse.json(
			{ data: null, error: { code: "SUDAH_DIKOREKSI", message: e.message } },
			{ status: 409 },
		);
	}
	if (e instanceof DonasiDitutupError) {
		return NextResponse.json(
			{ data: null, error: { code: "DONASI_DITUTUP", message: e.message } },
			{ status: 422 },
		);
	}
	if (e instanceof KontribusiVerifikatorSendiriError) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VERIFIKATOR_SENDIRI", message: e.message },
			},
			{ status: 422 },
		);
	}
	if (e instanceof KontribusiStatusError) {
		return NextResponse.json(
			{ data: null, error: { code: "STATUS_TIDAK_SAH", message: e.message } },
			{ status: 422 },
		);
	}
	console.error(`[donasi ${konteks}] gagal:`, e);
	return NextResponse.json(
		{ data: null, error: { code: "INTERNAL", message: "Terjadi kesalahan." } },
		{ status: 500 },
	);
}

/** Body JSON → objek, atau null kalau bukan JSON yang sah. */
export async function bacaBody(req: Request): Promise<unknown | null> {
	try {
		return await req.json();
	} catch {
		return null;
	}
}

export function balasTidakAdaBody(): NextResponse {
	return NextResponse.json(
		{ data: null, error: { code: "VALIDATION", message: "Body tidak valid" } },
		{ status: 422 },
	);
}
