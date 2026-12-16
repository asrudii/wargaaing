import { NextResponse } from "next/server";
import {
	bacaBody,
	balasErrorDonasi,
	balasTidakAdaBody,
} from "@/lib/api/donasi-http";
import { kontribusiCreateSchema } from "@/lib/schemas/donasi";
import type { DonasiDenganProgres } from "@/lib/services/donasi";
import { listDonasi } from "@/lib/services/donasi";
import { catatKontribusiRw, daftarDonasiRw } from "@/lib/services/donasi-rw";
import { catatKontribusi } from "@/lib/services/donasi-tulis";
import { currentTenant } from "@/lib/tenant/context";
import { publicRoute } from "@/lib/tenant/public-route";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/publik/donasi?rt=<slug> — kegiatan donasi yang sedang dibuka,
 * untuk TAMU (belum login) yang ingin berdonasi.
 *
 * Bentuk balasannya adalah bentuk WARGA (tanpa kolom operasional: email
 * pemberi, email pengurus). Tamu tidak boleh menerima lebih banyak daripada
 * warga hanya karena ia tidak punya akun.
 *
 * RT WAJIB dipilih (`?rt=`) — `publicRoute` menolak dengan 422 kalau kosong.
 * Alasannya bukan kerapian: tanpa itu, donasi tamu bisa tercatat di RT lain
 * tanpa satu pun galat.
 */
export async function GET(req: Request) {
	const kodeRw = kodeRwPublik(req);
	if (kodeRw !== null) {
		if (kodeRw !== rwAkunSesi({ role: "rw" }))
			return NextResponse.json(
				{
					data: null,
					error: { code: "RW_TAK_DIKENAL", message: "RW tidak ditemukan." },
				},
				{ status: 422 },
			);
		const rows = await daftarDonasiRw(kodeRw);
		return NextResponse.json({
			data: rows.map((d) => bentukPublik(d, `Wilayah RW ${kodeRw}`)),
			error: null,
		});
	}
	return publicRoute(req, async () => {
		const rows = await listDonasi(currentTenant().idRt);
		return NextResponse.json({
			data: rows.map((d) => bentukPublik(d)),
			error: null,
		});
	});
}

/**
 * `?rw=` untuk kegiatan MILIK RW (cakupan "publik" pilihan Udi 2026-10-01),
 * `null` kalau tamu memilih RT seperti biasa.
 *
 * Deployment ini melayani SATU RW (`NEXT_PUBLIC_RW`), jadi kode di luar itu
 * ditolak 422 — sama seperti RT yang tak ada di registry.
 */
function kodeRwPublik(req: Request): string | null {
	const kode = new URL(req.url).searchParams.get("rw")?.trim();
	return kode ? kode : null;
}

/** Hanya kegiatan yang masih menerima donasi yang ditampilkan ke tamu. */
function bentukPublik(d: DonasiDenganProgres, namaRt?: string) {
	return {
		id: d.row.id_donasi,
		judul: d.row.judul,
		deskripsi: d.row.deskripsi,
		target: d.row.target,
		tenggat: d.row.tenggat,
		bank_tujuan: d.row.bank_tujuan,
		nomor_tujuan: d.row.nomor_tujuan,
		kontak_penanggung_jawab: d.row.kontak_penanggung_jawab,
		terkumpul: d.terkumpul,
		jumlahKontribusi: d.jumlahKontribusi,
		persen: d.persen,
		bisaTerimaDonasi: d.bisaTerimaDonasi,
		namaRt: namaRt ?? currentTenant().namaRt,
	};
}

/**
 * POST /api/v1/publik/donasi?rt=<slug> — TAMU menyatakan donasinya.
 *
 * Beda dari jalur warga (`POST /api/v1/donasi/[id]/kontribusi`) HANYA pada
 * identitas pemberi: tidak ada sesi, jadi `dibuat_oleh` diisi penanda tamu dan
 * donasinya tetap lahir `MENUNGGU` sampai pengurus mencocokkan mutasi.
 *
 * `id_rt` TETAP tidak dipercaya dari body — ia datang dari `?rt=` yang sudah
 * divalidasi terhadap registry. Body tamu tidak boleh menentukan spreadsheet
 * mana yang ditulisi.
 *
 * Batas penyalahgunaan: ini endpoint tulis tanpa login. Yang menjaganya adalah
 * status `MENUNGGU` (uang tidak pernah dianggap masuk sebelum pengurus
 * memverifikasi mutasi), jadi klaim palsu tidak menambah saldo apa pun.
 */
export async function POST(req: Request) {
	const kodeRw = kodeRwPublik(req);
	if (kodeRw !== null) {
		if (kodeRw !== rwAkunSesi({ role: "rw" }))
			return NextResponse.json(
				{
					data: null,
					error: { code: "RW_TAK_DIKENAL", message: "RW tidak ditemukan." },
				},
				{ status: 422 },
			);
		return terimaKontribusi(req, (idDonasi, data) =>
			catatKontribusiRw(idDonasi, data, PENANDA_TAMU, kodeRw),
		);
	}
	return publicRoute(req, async () =>
		terimaKontribusi(req, (idDonasi, data) =>
			catatKontribusi(idDonasi, data, PENANDA_TAMU),
		),
	);
}

/** Badan POST yang sama untuk jalur RT dan jalur RW. */
async function terimaKontribusi(
	req: Request,
	catat: (
		idDonasi: string,
		data: Parameters<typeof catatKontribusi>[1],
	) => Promise<unknown>,
) {
	const body = await bacaBody(req);
	if (body === null) return balasTidakAdaBody();

	const parsed = kontribusiCreateSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDATION",
					message: parsed.error.issues[0]?.message ?? "Data tidak valid",
					issues: parsed.error.issues,
				},
			},
			{ status: 422 },
		);
	}

	const idDonasi = new URL(req.url).searchParams.get("id") ?? "";
	if (!idDonasi) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "ID_DONASI_WAJIB",
					message: "Donasi tidak ditentukan.",
				},
			},
			{ status: 422 },
		);
	}

	try {
		const row = await catat(idDonasi, parsed.data);
		return NextResponse.json({ data: row, error: null }, { status: 201 });
	} catch (e) {
		return balasErrorDonasi(e, "kontribusi publik POST");
	}
}

/**
 * Penanda `dibuat_oleh` untuk donasi tanpa akun.
 *
 * Sengaja BUKAN email dan BUKAN string kosong: kolom ini dipakai pengurus untuk
 * mencegah memverifikasi kontribusinya sendiri, dan baris kosong akan terbaca
 * seperti data rusak. Nilai ini juga memberi tahu pengurus di layar verifikasi
 * bahwa klaim datang dari tamu — konteks yang mengubah cara memeriksanya.
 *
 * TIDAK `export`: Next.js hanya mengizinkan ekspor baku dari `route.ts`
 * (GET/POST/dst). Ekspor tambahan ditolak type-checker bawaan `next build`
 * dengan TS2344, dan kegagalan itu HANYA muncul saat build — `tsc --noEmit`
 * di CI tidak memeriksa `.next/types/**`, jadi CI hijau walau Vercel merah
 * (insiden PR #21, 2026-10-04).
 */
const PENANDA_TAMU = "tamu";
