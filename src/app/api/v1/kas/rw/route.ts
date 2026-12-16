import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehLihatKasRw } from "@/lib/auth/roles";
import {
	bacaFilterKas,
	kasCreateSchema,
	kasStornoSchema,
} from "@/lib/schemas/kas";
import {
	catatKasRw,
	KasNotFoundError,
	KasSudahStornoError,
	koreksiKasRw,
	listKasRwSendiri,
} from "@/lib/services/kas";

export const runtime = "nodejs";

/**
 * /api/v1/kas/rw — BUKU KAS RW SENDIRI.
 *
 * DIUBAH Udi 2026-09-28: "kas rw itu harus punya sendiri, bukan gabungan kas
 * dari RT. ganti jadi private untuk RW seperti per RT. jadi RW juga punya kas.
 * bisa nambah keluar yang tidak melibatkan RT."
 *
 * Sebelumnya berkas ini GET-only, dan komentarnya menegaskan "tak akan pernah
 * ada" POST/PATCH/DELETE. Model lamanya: RW hanya mengintip jumlah kas RT-nya.
 * Itu membuat RW tak punya uang sendiri padahal RW menerima iuran wilayah dan
 * mengeluarkan biaya yang bukan urusan RT.
 *
 * Sekarang buku RW setara kas RT: bisa dicatat, dikoreksi lewat entri balik,
 * dan TIDAK melibatkan RT mana pun — datanya di tab `kas_rw` spreadsheet
 * management, bukan diirisan dari spreadsheet RT.
 *
 * Pagar: HANYA `rw` + `superadmin` (`bolehLihatKasRw`). Warga dan pengurus RT
 * DITOLAK — buku RW bukan milik mereka, dan mencampurnya dengan buku RT adalah
 * persis yang diminta untuk dihentikan.
 */

/**
 * Sesi + pagar peran + pagar status, dalam satu tempat.
 *
 * Dikembalikan sebagai `NextResponse` (bukan dilempar) supaya tiap handler bisa
 * `return` apa adanya — pola yang sama dengan `rejectIfAggregate`.
 */
async function pagarKasRw(): Promise<
	{ ok: true; email: string } | { ok: false; res: NextResponse }
> {
	const session = await auth();
	if (!session?.user) {
		return {
			ok: false,
			res: NextResponse.json(
				{ data: null, error: { code: "UNAUTHENTICATED" } },
				{ status: 401 },
			),
		};
	}
	if (session.user.status !== "aktif") {
		return {
			ok: false,
			res: NextResponse.json(
				{
					data: null,
					error: {
						code: "AKUN_TIDAK_AKTIF",
						message: "Akunmu belum aktif. Hubungi pengelola aplikasi.",
					},
				},
				{ status: 403 },
			),
		};
	}
	if (!bolehLihatKasRw(session.user.role)) {
		return {
			ok: false,
			res: NextResponse.json(
				{
					data: null,
					error: {
						code: "FORBIDDEN",
						message:
							"Kas RW hanya untuk pengurus RW. Kas RT kamu ada di halaman Kas Warga.",
					},
				},
				{ status: 403 },
			),
		};
	}
	return { ok: true, email: session.user.email ?? "" };
}

/** GET — daftar buku RW + ringkasan. */
export async function GET(req: Request) {
	const p = await pagarKasRw();
	if (!p.ok) return p.res;

	const filter = bacaFilterKas(new URL(req.url).searchParams);
	try {
		const data = await listKasRwSendiri(filter);
		return NextResponse.json({ data, error: null });
	} catch (e) {
		// Kuota Sheets punya pesan sendiri (lihat bersihkanGalatSheets) dan
		// sengaja dibiarkan naik apa adanya supaya UI menampilkan "tunggu ±1
		// menit" alih-alih 500 kosong.
		console.error("[kas/rw] GAGAL baca", e);
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "GAGAL_BACA",
					message: e instanceof Error ? e.message : String(e),
				},
			},
			{ status: 500 },
		);
	}
}

/** POST — catat satu transaksi ke buku RW. */
export async function POST(req: Request) {
	const p = await pagarKasRw();
	if (!p.ok) return p.res;

	const body = await req.json().catch(() => null);
	const parsed = kasCreateSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDASI",
					message: "Data transaksi tidak sah.",
					detail: parsed.error.flatten().fieldErrors,
				},
			},
			{ status: 422 },
		);
	}

	try {
		const row = await catatKasRw(parsed.data, p.email);
		return NextResponse.json({ data: row, error: null }, { status: 201 });
	} catch (e) {
		console.error("[kas/rw] GAGAL catat", e);
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "GAGAL_CATAT",
					message: e instanceof Error ? e.message : String(e),
				},
			},
			{ status: 500 },
		);
	}
}

/**
 * PATCH — koreksi satu transaksi dengan entri balik (`?id=`).
 *
 * Buku append-only: baris asli TIDAK dihapus, hanya ditandai tercoret lewat
 * entri balik yang menunjuk `storno_untuk`. Koreksi kedua atas baris yang sama
 * ditolak service (409) supaya klik dobel tidak mengubah saldo dua kali.
 */
export async function PATCH(req: Request) {
	const p = await pagarKasRw();
	if (!p.ok) return p.res;

	const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
	if (!id) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "ID_WAJIB", message: "Parameter `id` wajib diisi." },
			},
			{ status: 422 },
		);
	}

	const body = await req.json().catch(() => ({}));
	const parsed = kasStornoSchema.safeParse(body ?? {});
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDASI",
					message: "Keterangan koreksi tidak sah.",
					detail: parsed.error.flatten().fieldErrors,
				},
			},
			{ status: 422 },
		);
	}

	try {
		const hasil = await koreksiKasRw(id, parsed.data.keterangan, p.email);
		return NextResponse.json({ data: hasil, error: null });
	} catch (e) {
		if (e instanceof KasNotFoundError) {
			return NextResponse.json(
				{ data: null, error: { code: "TIDAK_ADA", message: e.message } },
				{ status: 404 },
			);
		}
		if (e instanceof KasSudahStornoError) {
			return NextResponse.json(
				{ data: null, error: { code: "SUDAH_KOREKSI", message: e.message } },
				{ status: 409 },
			);
		}
		console.error("[kas/rw] GAGAL koreksi", e);
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "GAGAL_KOREKSI",
					message: e instanceof Error ? e.message : String(e),
				},
			},
			{ status: 500 },
		);
	}
}
