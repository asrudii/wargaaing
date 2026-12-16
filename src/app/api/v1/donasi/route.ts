import { NextResponse } from "next/server";
import {
	bacaBody,
	balasErrorDonasi,
	balasTidakAdaBody,
} from "@/lib/api/donasi-http";
import { auth } from "@/lib/auth";
import {
	bolehKelolaDonasiEfektif,
	bolehKelolaDonasiRw,
	jangkauanSahWilayah,
} from "@/lib/auth/roles";
import { donasiCreateSchema } from "@/lib/schemas/donasi";
import {
	type DonasiDenganProgres,
	proyeksiDonasiPublik,
	proyeksiKontribusiPublik,
} from "@/lib/services/donasi";
import {
	ambilDonasiRw,
	buatDonasiRw,
	daftarDonasiRw,
	daftarKontribusiRw,
} from "@/lib/services/donasi-rw";
import {
	buatDonasi,
	getDonasi,
	getDonasiLintasRt,
	listDonasi,
	listDonasiLintasRt,
	listKontribusi,
} from "@/lib/services/donasi-tulis";
import { withSessionTenant, withViewTenant } from "@/lib/tenant/resolve";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/donasi — daftar kegiatan donasi + progresnya
 * (PRD-eRTe-Donasi-Per-Event-v1.0 §6.2).
 *
 * Boleh dibaca SEMUA peran, termasuk warga: transparansi donasi adalah inti
 * fiturnya. Karena itu respons memakai proyeksi publik (tanpa email pengurus,
 * tanpa id_rt) — warga tidak perlu tahu kolom operasional.
 *
 * Mode "Semua RT" (superadmin): daftar gabungan lintas RT, tiap baris membawa
 * `_id_rt`. Sebelum ini modul donasi membalas 422 RT_HARUS_DIPILIH di mode itu
 * — padahal /kas, /keluarga, /warga, /pengaduan, dan /surat semuanya sudah
 * melayaninya, jadi /donasi tampak rusak bagi superadmin (laporan Udi 21 Sep).
 *
 * `?id=` mengambil satu kegiatan beserta daftar kontribusinya (jalur warga).
 */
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
					code: "AKUN_BELUM_AKTIF",
					message: "Akunmu belum aktif. Hubungi pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}
	const rw = session.user.role === "rw";
	const kodeRw = rw ? rwAkunSesi(session.user) : "";
	// RW tak punya `id_rt` (wilayahnya dari env), jadi pagar RT tak berlaku
	// untuknya — tapi hanya kalau env wilayahnya memang diisi: app yang belum
	// diatur RW-nya harus gagal-tertutup, bukan melayani data kosong seolah
	// tak ada kegiatan.
	if (rw && !kodeRw) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RW_TAK_TERDEFINISI",
					message: "Wilayah RW belum diatur di deployment ini.",
				},
			},
			{ status: 403 },
		);
	}
	if (!rw && !jangkauanSahWilayah(session.user.role, session.user.idRt)) {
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

	const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";

	/** Satu kegiatan + kontribusinya. Warga melihat bentuk publik. */
	const satuKegiatan = async (
		dapat: () => Promise<DonasiDenganProgres | null>,
		opsi?: {
			pengurus?: boolean;
			kontribusi?: (
				idDonasi: string,
			) => Promise<Awaited<ReturnType<typeof listKontribusi>>>;
		},
	) => {
		const satu = await dapat();
		// 404, bukan 403: keberadaan kegiatan RT lain tidak perlu bocor.
		if (!satu) return null;
		// Donasi RT privat per RT (keputusan Udi 2026-10-01). Jalur RW juga
		// lewat sini, tapi tab-nya global dan kontribusinya dibaca dari sana.
		const pengurus =
			opsi?.pengurus ??
			bolehKelolaDonasiEfektif(session.user.role, session.user.status);
		const kontribusi = opsi?.kontribusi
			? await opsi.kontribusi(satu.row.id_donasi)
			: await listKontribusi(satu.row.id_donasi, satu.row.id_rt);
		return {
			row: satu.row,
			terkumpul: satu.terkumpul,
			jumlahKontribusi: satu.jumlahKontribusi,
			persen: satu.persen,
			bisaTerimaDonasi: satu.bisaTerimaDonasi,
			// Warga tidak melihat email pemberi; pengurus melihat semua.
			kontribusi: pengurus ? kontribusi : proyeksiKontribusiPublik(kontribusi),
		};
	};

	try {
		const data = await withViewTenant(
			req,
			async () => {
				if (id)
					return satuKegiatan(() =>
						getDonasi(id, session.user.idRt ?? undefined),
					);
				const daftar = await listDonasi(session.user.idRt ?? undefined);
				const pengurus = bolehKelolaDonasiEfektif(
					session.user.role,
					session.user.status,
				);
				return pengurus ? daftar : daftar.map(proyeksiDonasiPublik);
			},
			async () => {
				// Kegiatan donasi MILIK RW sendiri (keputusan Udi 2026-10-01:
				// "kan aku bilang harus punya donasi sendiri"). Tab global,
				// kunci `rw:<kode>`; donasi RT tetap tak terlihat dari sini.
				if (rw) {
					if (id)
						return satuKegiatan(() => ambilDonasiRw(id, kodeRw), {
							pengurus: true,
							kontribusi: (idDonasi) => daftarKontribusiRw(idDonasi, kodeRw),
						});
					return daftarDonasiRw(kodeRw);
				}
				if (id) return satuKegiatan(() => getDonasiLintasRt(id));
				return listDonasiLintasRt();
			},
		);

		if (data === null) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "NOT_FOUND", message: "Donasi tidak ditemukan." },
				},
				{ status: 404 },
			);
		}
		return NextResponse.json({ data, error: null });
	} catch (e) {
		// Semua error domain (termasuk mode "Semua RT") dipetakan di satu tempat,
		// supaya jalur baca dan jalur tulis memberi status yang sama.
		return balasErrorDonasi(e, "GET");
	}
}

/**
 * POST /api/v1/donasi — pengurus membuka donasi baru (§6.1).
 *
 * `id_rt` diambil dari SESI, tidak pernah dari body: ini jalur tulis pertama
 * yang boleh dipicu warga di modul keuangan, dan mempercayai id_rt dari klien
 * akan membuat warga RT A bisa menyetor ke kegiatan RT B (§6.4).
 */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	const rw = session.user.role === "rw";
	const kodeRw = rw ? rwAkunSesi(session.user) : "";
	const bolehRw =
		rw &&
		bolehKelolaDonasiRw(session.user.role, session.user.status) &&
		!!kodeRw;
	if (
		!bolehKelolaDonasiEfektif(session.user.role, session.user.status) &&
		!bolehRw
	) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message:
						"Hanya pengurus RT (ketua/sekretaris) yang bisa membuka donasi RT, dan pengurus RW untuk kegiatan donasi RW.",
				},
			},
			{ status: 403 },
		);
	}

	const body = await bacaBody(req);
	if (body === null) return balasTidakAdaBody();

	const parsed = donasiCreateSchema.safeParse(body);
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
		// `id_rt` diambil dari TENANT AKTIF, bukan `session.user.idRt`: baris
		// selalu milik RT yang sheet-nya sedang ditulis, dan bagi pengurus RT
		// nilainya sama saja (resolver mengembalikan RT sendiri).
		// `?? ""` sengaja: baris tanpa `id_rt` ditolak pembaca (fail-closed),
		// jauh lebih aman daripada menebak RT.
		const row = bolehRw
			? await buatDonasiRw(
					parsed.data,
					session.user.email ?? "pengurus-rw",
					kodeRw,
				)
			: await withSessionTenant(req, async () => {
					const { activeTenant } = await import("@/lib/tenant/active");
					const tenant = await activeTenant(req);
					return buatDonasi(
						parsed.data,
						tenant.idRt,
						session.user.email ?? "pengurus",
					);
				});
		return NextResponse.json({ data: row, error: null }, { status: 201 });
	} catch (e) {
		return balasErrorDonasi(e, "POST");
	}
}
