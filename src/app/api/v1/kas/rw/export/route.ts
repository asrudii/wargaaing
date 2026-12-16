import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehLihatKasRw } from "@/lib/auth/roles";
import { selCsv } from "@/lib/csv";
import { bacaFilterKas } from "@/lib/schemas/kas";
import { listKasRwSendiri } from "@/lib/services/kas";

export const runtime = "nodejs";

/**
 * GET /api/v1/kas/rw/export — unduh BUKU KAS RW sebagai CSV.
 *
 * Dibuat 2026-09-28 bersama buku RW-nya sendiri ("RW juga punya kas"). Tanpa
 * berkas ini, tombol CSV di `/kas-rw` menunjuk ke rute yang tak ada dan
 * mengunduh halaman HTML galat dengan nama berakhiran `.csv` — kegagalan yang
 * tampak seperti sukses.
 *
 * Rentang yang diekspor = saringan yang sedang tampil, lewat parameter yang
 * sama dengan GET `/kas/rw`, jadi yang diunduh selalu sama dengan yang dilihat.
 *
 * Kolom SAMA dengan kas RT (`tanggal, jenis, kategori, nominal, keterangan`) dan
 * TANPA kolom `rt`: buku RW tidak berisi baris milik RT mana pun, jadi kolom itu
 * akan selalu kosong — dan kolom kosong membuat orang mengira datanya hilang.
 * `dibuat_oleh` tetap tidak ikut, dengan alasan yang sama seperti ekspor kas RT.
 *
 * Guard identik dengan GET `/kas/rw` — `bolehLihatKasRw` + status aktif. Kalau
 * ekspor memakai guard tersendiri, cepat atau lambat ia jadi celah yang tidak
 * ikut diperketat saat aturan bukunya berubah.
 */

const KOLOM = [
	"tanggal",
	"jenis",
	"kategori",
	"nominal",
	"keterangan",
] as const;

/** Label periode untuk nama berkas — supaya orang tahu apa yang ia unduh. */
function labelPeriode(f: { bulan?: string; dari?: string; sampai?: string }) {
	if (f.bulan) return f.bulan;
	if (f.dari || f.sampai) return `${f.dari ?? "awal"}_${f.sampai ?? "kini"}`;
	return "semua";
}

export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (session.user.status !== "aktif") {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "AKUN_TIDAK_AKTIF",
					message: "Akunmu belum aktif. Hubungi pengelola aplikasi.",
				},
			},
			{ status: 403 },
		);
	}
	if (!bolehLihatKasRw(session.user.role)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Buku kas RW hanya untuk pengurus RW.",
				},
			},
			{ status: 403 },
		);
	}

	const filter = bacaFilterKas(new URL(req.url).searchParams);
	const { rows } = await listKasRwSendiri(filter);

	const lines = [
		KOLOM.join(","),
		...rows.map((r) => KOLOM.map((k) => selCsv(r[k] ?? "")).join(",")),
	];
	// BOM supaya Excel membaca UTF-8 (keterangan berbahasa Indonesia).
	const body = `\uFEFF${lines.join("\r\n")}`;

	return new NextResponse(body, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="kas-rw-${labelPeriode(filter)}.csv"`,
		},
	});
}
