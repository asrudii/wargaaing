import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { jangkauanSah, pengurusEfektif } from "@/lib/auth/roles";
import { bacaFilterKas, kasCreateSchema } from "@/lib/schemas/kas";
import { catatKas, listKas, susunKas } from "@/lib/services/kas";
import { AggregateModeError } from "@/lib/tenant/active";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withSessionTenant, withViewTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * GET /api/v1/kas — buku kas RT (PRD Kas & Iuran v1.0 §6).
 *
 * Filter: `?bulan=YYYY-MM`, `?dari=&sampai=` (YYYY-MM-DD, inklusif),
 * `?jenis=MASUK|KELUAR`, `?kategori=<KATEGORI_KAS>` — semuanya menumpuk (AND).
 * Daftar DAN masuk/keluar mengikuti saringan; saldo tetap sepanjang masa
 * (§4.1 langkah 1). Nilai tak sah dibuang, bukan 422: ini saringan tampilan.
 *
 * Pengurus-only di fase ini. `warga` read-only menyusul di Fase C lewat
 * `/kas/publik`, bukan dengan melonggarkan guard di sini — jalur baca warga
 * punya bentuk respons sendiri (tanpa kolom operasional, §6).
 *
 * Mode "Semua RT" (superadmin): buku kas gabungan lintas RT via aggregateFlat,
 * tiap baris membawa `_id_rt`. Pengurus ber-id_rt selalu terkunci ke RT-nya.
 */
export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya pengurus RT yang bisa melihat buku kas.",
				},
			},
			{ status: 403 },
		);
	}
	// Cakupan harus terdefinisi: tanpa id_rt, `!idRt` di jalur agregat terbaca
	// sebagai "lihat semua RT" (kelas bug yang sama dengan users/route.ts).
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_BELUM_DIPILIH",
					message: "Akunmu belum terhubung ke RT. Hubungi pengelola aplikasi.",
				},
			},
			{ status: 403 },
		);
	}

	const filter = bacaFilterKas(new URL(req.url).searchParams);
	// withViewTenant yang memilih cabang: pengurus ber-id_rt → RT sendiri;
	// superadmin "Semua RT" → aggregateFn. Tidak perlu cek role di sini.
	const data = await withViewTenant(
		req,
		() => listKas(filter),
		async () => {
			// `opsional=true`: tab `kas` sah belum ada sebelum pencatatan pertama.
			const rows = await aggregateFlat("kas", undefined, true);
			return susunKas(rows, filter);
		},
	);
	return NextResponse.json({ data, error: null });
}

/**
 * POST /api/v1/kas — catat transaksi (append-only, §3).
 *
 * Sumber RT = sesi, bukan `?rt=`. Untuk pengurus ber-id_rt itu RT-nya sendiri;
 * superadmin di mode "Semua RT" tidak punya satu buku untuk ditulisi, jadi
 * `withSessionTenant` melempar AggregateModeError → ditangkap di bawah jadi 422
 * yang jelas. Guard `rejectIfAggregate` SENGAJA tidak dipakai: ia membaca RT
 * kosong sebagai aggregate, sehingga akun yang cookie `selected_rt`-nya tidak
 * ada (semua non-superadmin) ikut ditolak — kelas bug 3138d33.
 */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya pengurus RT yang bisa mencatat kas.",
				},
			},
			{ status: 403 },
		);
	}

	let body: unknown;
	try {
		body = await req.json();
	} catch {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", message: "Body tidak valid" },
			},
			{ status: 422 },
		);
	}

	const parsed = kasCreateSchema.safeParse(body);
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

	try {
		const row = await withSessionTenant(req, () =>
			catatKas(parsed.data, session.user.email ?? "pengurus"),
		);
		return NextResponse.json({ data: row, error: null }, { status: 201 });
	} catch (e) {
		if (e instanceof AggregateModeError) {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "RT_HARUS_DIPILIH",
						message: "Pilih RT spesifik untuk mencatat transaksi kas.",
					},
				},
				{ status: 422 },
			);
		}
		console.error("[kas POST] gagal:", e);
		return NextResponse.json(
			{
				data: null,
				error: { code: "INTERNAL", message: "Gagal menyimpan transaksi." },
			},
			{ status: 500 },
		);
	}
}
