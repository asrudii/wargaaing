import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { EKSTENSI_TIPE } from "@/lib/schemas/dokumen";
import {
	type Dokumen,
	getDokumenSemuaRt,
	tambahUnduhan,
} from "@/lib/services/dokumen";
import { simpanGet, simpanSiap } from "@/lib/simpan/client";

export const runtime = "nodejs";

const err = (code: string, message: string, status: number) =>
	NextResponse.json({ data: null, error: { code, message } }, { status });

/**
 * GET /api/v1/dokumen/[id]/unduh — kirim isi berkas.
 *
 * Berkas TIDAK pernah disajikan lewat URL penyimpanan langsung: objeknya privat, dan
 * yang boleh mengunduh harus diperiksa ulang di server (§7 aturan 4 & 5).
 *
 * Dokumen SHARED lintas RT (keputusan Udi 2026-09-28): pencarian selalu lintas
 * RT, apa pun `?rt=`-nya. Dua jalur yang tersisa hanya soal SIAPA yang minta:
 *  - Ada sesi  → pengurus mengunduh dokumen apa pun, termasuk `visibilitas:
 *    pengurus`; warga hanya dokumen non-`pengurus`.
 *  - Tanpa sesi → hanya `visibilitas: publik`.
 *
 * Dulu jalur tamu menuntut `?rt=<slug>` dan jalur pengurus dibatasi RT sesi.
 * Keduanya adalah sisa filter per RT yang sudah dibuang; tautan lama yang
 * masih membawa `?rt=` tetap jalan karena parameternya kini diabaikan.
 *
 * Dikirim sebagai `attachment` (§11 mitigasi): PDF berisi JS tidak pernah
 * dirender di origin aplikasi.
 */
export async function GET(
	_req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
	const { id } = await params;
	if (!id) return err("ID_KOSONG", "Dokumen tidak disebutkan.", 400);
	if (!simpanSiap())
		return err(
			"PENYIMPANAN_MATI",
			"Penyimpanan berkas belum dikonfigurasi.",
			503,
		);

	const session = await auth();

	// Dokumen SHARED lintas RT (keputusan Udi 2026-09-28), jadi pencariannya
	// TIDAK dibatasi RT pemanggil: `getDokumenSemuaRt` menemukan dokumen dari
	// RT mana pun dan mengembalikan tenant pemilik barisnya, yang dipakai
	// untuk memasang konteks spreadsheet yang benar saat membuka objek.
	const kirim = async (dokumen: Dokumen, bolehLihatPengurus: boolean) => {
		if (dokumen.visibilitas === "pengurus" && !bolehLihatPengurus) {
			// 404, bukan 403: jangan membocorkan bahwa dokumennya ada.
			return err("TIDAK_DITEMUKAN", "Dokumen tidak ada.", 404);
		}

		const isi = await simpanGet(dokumen.kunciObjek);
		if (!isi)
			return err(
				"BERKAS_HILANG",
				"Berkas tidak ditemukan di penyimpanan.",
				410,
			);

		// Penghitung best-effort; tidak memblokir unduhan.
		void tambahUnduhan(dokumen);

		const ext = EKSTENSI_TIPE[dokumen.tipeFile] ?? "bin";
		const namaUnduh = dokumen.namaFile?.trim() || `${dokumen.judul}.${ext}`;
		return new NextResponse(isi as unknown as BodyInit, {
			status: 200,
			headers: {
				"content-type": dokumen.tipeFile,
				"content-length": String(isi.byteLength),
				// attachment + nama aman: cegah render inline di origin ini.
				"content-disposition": `attachment; filename="${namaUnduh.replace(/["\\]/g, "")}"`,
				"cache-control": "private, no-store",
				"x-content-type-options": "nosniff",
			},
		});
	};

	// Cari lintas RT (dokumen shared), lalu jalankan pengiriman di dalam
	// konteks tenant PEMILIK baris itu — di situlah kredensial spreadsheet
	// untuk membuka objeknya berada.
	const ketemu = await getDokumenSemuaRt(id);
	if (!ketemu) return err("TIDAK_DITEMUKAN", "Dokumen tidak ada.", 404);

	if (session?.user) {
		if (session.user.status !== "aktif") {
			return err(
				"AKUN_BELUM_AKTIF",
				"Akunmu belum aktif. Hubungi pengurus RT.",
				403,
			);
		}
		const bolehLihatPengurus = pengurusEfektif(
			session.user.role,
			session.user.status,
		);
		// Pengurus mana pun (termasuk ketua RW/RT) boleh mengunduh SEMUA
		// dokumen dari RT mana pun — itu inti "semua pengurus boleh manage".
		if (ketemu.dokumen.visibilitas === "pengurus" && !bolehLihatPengurus) {
			return err("TIDAK_DITEMUKAN", "Dokumen tidak ada.", 404);
		}
		// Tab `dokumen` kini GLOBAL (sheet management), jadi `kirim` tidak butuh
		// konteks tenant: `ketemu.tenant` bisa null untuk unggahan pengurus RW.
		// Dulu `runWithTenant` wajib karena metadata dibaca dari spreadsheet
		// RT pemilik; itu sudah tidak berlaku.
		return kirim(ketemu.dokumen, bolehLihatPengurus);
	}

	// TAMU: hanya `visibilitas: publik`, apa pun `?rt=`-nya. Tanpa `?rt=`
	// maupun dengan `?rt=01` hasilnya sama — dokumen shared dan sudah
	// ditandai publik oleh pengurus. 404 (bukan 403) supaya keberadaan
	// dokumen internal tidak bocor.
	if (ketemu.dokumen.visibilitas !== "publik") {
		return err("TIDAK_DITEMUKAN", "Dokumen tidak ada.", 404);
	}
	return kirim(ketemu.dokumen, false);
}
