import { after, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { klaimWargaSchema } from "@/lib/schemas/registrasi";
import { dorong, pesanPendaftarBaru } from "@/lib/services/dorong";
import { getRawByEmail, setKlaimIdentitas } from "@/lib/sheets/users";
import { findTenant } from "@/lib/tenant/registry";

export const runtime = "nodejs";

/** GET /api/v1/registrasi/klaim — klaim yang sudah tersimpan untuk akun ini. */
export async function GET() {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	const u = await getRawByEmail(session.user.email);
	return NextResponse.json({
		data: {
			status: u?.status ?? "pending",
			id_rt: u?.idRt ?? "",
			no_kk: u?.noKkKlaim ?? "",
			nik: u?.nikKlaim ?? "",
			nama: u?.namaKlaim ?? "",
			no_hp: u?.noHp ?? "",
		},
		error: null,
	});
}

/**
 * PUT /api/v1/registrasi/klaim — warga mengisi/memperbaiki klaim identitasnya.
 *
 * Boleh diulang selama masih `pending` (warga sering salah ketik NIK 16 digit).
 * Akun yang sudah `aktif` tidak bisa mengubah klaim: itu akan memindahkan
 * ikatan keluarga tanpa sepengetahuan Ketua RT.
 *
 * Warga memilih RT sendiri (id_rt di form). Route memvalidasi RT itu ada di
 * registry, lalu menyimpan klaim + id_rt ke akun. Tidak mencocokkan ke data
 * sistem — approval cukup pengurus yang menilai, bukan sistem yang nge-match.
 */
export async function PUT(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	const u = await getRawByEmail(session.user.email);
	if (u?.status === "aktif") {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "SUDAH_AKTIF",
					message: "Akun sudah aktif. Hubungi pengurus RT untuk ubah data.",
				},
			},
			{ status: 409 },
		);
	}

	const parsed = klaimWargaSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	// Validasi id_rt: harus ada di registry. 422 ramah, bukan 500.
	const tenant = await findTenant(parsed.data.id_rt);
	if (!tenant) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_TIDAK_DIKENAL",
					message: "RT yang kamu pilih tidak dikenal. Hubungi pengurus.",
				},
			},
			{ status: 422 },
		);
	}

	// Simpan klaim + id_rt ke akun (di registry spreadsheet).
	await setKlaimIdentitas(session.user.email, {
		noKk: parsed.data.no_kk,
		nik: parsed.data.nik,
		nama: parsed.data.nama,
		noHp: parsed.data.no_hp,
		idRt: parsed.data.id_rt,
	});

	// Kabari pengurus setiap kali klaim disimpan (bukan hanya saat cocok).
	after(() => dorong(pesanPendaftarBaru({ nama: parsed.data.nama })));

	return NextResponse.json({
		data: { tersimpan: true },
		error: null,
	});
}
