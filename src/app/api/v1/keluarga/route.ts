import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { keluargaCreateSchema } from "@/lib/schemas/keluarga";
import {
	createKeluarga,
	DuplicateError,
	listKeluarga,
	listKeluargaFresh,
} from "@/lib/services/keluarga";
import { isAggregateMode, selectedTenantSlug } from "@/lib/tenant/active";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withSessionTenant, withViewTenant } from "@/lib/tenant/resolve";
import {
	bolehLihatDataWarga,
	cakupanWarga,
	rwAkunSesi,
	rwPunyaWilayah,
} from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/keluarga — list active KK (§5.3.4).
 *
 * Pengurus RT: RT-nya sendiri. Pengurus RW: agregat RT di wilayahnya (Udi
 * 2026-09-23). Superadmin: semua RT.
 */
export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	// Status akun ikut menentukan: pendaftar ber-role ketua yang belum
	// disetujui tidak boleh membaca register RT (sebelumnya lolos).
	if (!bolehLihatDataWarga(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Akun kamu belum disetujui pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}
	const slug = await selectedTenantSlug(req);
	const cakupan = await cakupanWarga(
		session.user.role,
		rwAkunSesi(session.user),
		slug,
	);
	// Dua keadaan berbeda yang sama-sama menghasilkan cakupan kosong:
	// wilayah akun tak terdefinisi (salah konfigurasi → 403) vs switcher memilih
	// RT di luar wilayah (pilihan kosong yang sah). Hanya yang pertama error.
	if (session.user.role === "rw") {
		const wilayah = rwAkunSesi(session.user);
		if (!(await rwPunyaWilayah(wilayah))) {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "RW_TAK_TERDEFINISI",
						message:
							"Wilayah RW akunmu belum terdefinisi. Hubungi pengelola aplikasi.",
					},
				},
				{ status: 403 },
			);
		}
	}
	// `rw` TIDAK lewat `withViewTenant`: resolver itu menuntut tenant tunggal
	// dari sesi, dan `rw` tak punya `id_rt` → melempar → 500. `aggregateFlat`
	// sudah membungkus tiap RT dengan konteksnya sendiri.
	const agregat =
		session.user.role === "superadmin" || session.user.role === "rw";
	let data: Awaited<ReturnType<typeof listKeluarga>>;
	if (session.user.role === "rw") {
		data = await aggregateFlat("keluarga", cakupan);
	} else if (session.user.role === "superadmin") {
		data = await withViewTenant(
			req,
			() => listKeluarga(),
			() => aggregateFlat("keluarga", cakupan),
		);
	} else {
		data = await withViewTenant(req, () => listKeluarga());
	}

	const { searchParams } = new URL(req.url);
	const filterRt = searchParams.get("filter_rt")?.trim().toLowerCase();
	// `filter_rt` hanya boleh MEMPERSEMPIT cakupan yang sudah sah.
	if (filterRt && agregat) {
		return NextResponse.json({
			data: data.filter((r) => r._id_rt === filterRt),
			error: null,
		});
	}
	return NextResponse.json({ data, error: null });
}

/** POST /api/v1/keluarga — create KK + members (§5.3.4). Any APPROVED user. */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	// Menulis data warga sama dengan memakai aplikasinya. Akun yang belum
	// disetujui belum boleh — dulu guard di sini hanya "ada sesi", jadi
	// pendaftar yang masih `pending` bisa membuat KK.
	if (session.user.status !== "aktif") {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Akun kamu belum disetujui pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	// Pengurus RW read-only (PRD Role RW §4): ia mengawasi lintas-RT, bukan
	// mengurus data warga. Tanpa guard ini, `_rw` lolos `isAggregateMode`
	// (bukan `_all`) lalu `withSessionTenant` melempar → 500, bukan penolakan
	// yang jelas.
	if (session.user.role === "rw") {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RW_READ_ONLY",
					message:
						"Pengurus RW hanya bisa melihat data. Perubahan data warga dilakukan pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	// Superadmin mode aggregate → wajib pilih RT spesifik di form
	const slug = await selectedTenantSlug(req);
	if (await isAggregateMode(slug)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_HARUS_DIPILIH",
					message: "Pilih RT spesifik di form untuk melakukan perubahan data.",
				},
			},
			{ status: 422 },
		);
	}

	const parsed = keluargaCreateSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	try {
		// Daftar segar dibaca sesudah tulis, di konteks tenant yang sama: klien
		// memakainya untuk mengisi cache langsung, sehingga KK pendaftar baru
		// muncul di daftar tanpa refresh (laporan 12 Sep).
		const hasil = await withSessionTenant(req, async () => ({
			row: await createKeluarga(
				parsed.data,
				session.user.email,
				pengurusEfektif(session.user.role, session.user.status),
			),
			daftar: await listKeluargaFresh(),
		}));
		return NextResponse.json({ data: hasil, error: null }, { status: 201 });
	} catch (e) {
		if (e instanceof DuplicateError) {
			return NextResponse.json(
				{ data: null, error: { code: "DUPLICATE", message: e.message } },
				{ status: 409 },
			);
		}
		throw e;
	}
}
