import { after, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bolehFiturWarga } from "@/lib/auth/roles";
import { suratCreateSchema } from "@/lib/schemas/surat";
import { dorong, pesanSuratBaru } from "@/lib/services/dorong";
import { ajukanSurat, WargaTidakDitemukanError } from "@/lib/services/surat";
import { getRawByEmail } from "@/lib/sheets/users";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * POST /api/v1/surat/ajukan — warga yang sudah disetujui mengajukan surat.
 *
 * Tidak ada rate limit / honeypot di sini: akunnya sudah lewat approval Ketua
 * RT, jadi penyalahgunaan punya nama dan bisa dicabut. Anti-spam pindah ke
 * pintu registrasi.
 *
 * rejectIfAggregate sengaja TIDAK dipakai di sini. Dulu dipasang untuk menolak
 * superadmin mode aggregate, tapi `isAggregateMode()` menganggap RT KOSONG
 * sebagai aggregate — dan akun warga tidak punya cookie `selected_rt` sama
 * sekali. Akibatnya SETIAP pengajuan surat ditolak 422 RT_HARUS_DIPILIH,
 * termasuk milik warga yang mengirim `?rt=` (client mengirim RT dari akun).
 *
 * Pengaman yang benar sudah ada di `withSessionTenant`: akun ber-id_rt selalu
 * dipaku ke RT-nya sendiri, dan superadmin tanpa id_rt tidak sampai ke sini
 * karena tidak punya `idKeluargaTerkait` (keluar 409 AKUN_BELUM_TERIKAT).
 */
export async function POST(req: Request) {
	const session = await auth();
	if (session?.user.status !== "aktif" || !bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}

	const akun = await getRawByEmail(session.user.email);
	// NIK kini OPSIONAL di form klaim, jadi dua keadaan ini bisa terjadi:
	// akun belum dihubungkan pengurus ke KK, atau warga mengosongkan NIK-nya.
	// Pesannya menyebut keduanya — dulu hanya menyebut "belum terhubung", dan
	// warga yang memang mengosongkan NIK akan mencari masalah yang salah.
	if (!akun?.idKeluargaTerkait || !akun.nikKlaim) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "AKUN_BELUM_TERIKAT",
					message:
						"Akunmu belum terhubung ke data keluarga, atau NIK-mu belum diisi. Hubungi pengurus RT.",
				},
			},
			{ status: 409 },
		);
	}

	// Tangkap setelah guard supaya TS narrow tipe di dalam closure.
	const idKeluarga = akun.idKeluargaTerkait;
	const nik = akun.nikKlaim;

	const parsed = suratCreateSchema.safeParse(await req.json());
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
		const hasil = await withSessionTenant(req, () =>
			ajukanSurat(parsed.data, {
				email: akun.email,
				idKeluarga,
				nik,
			}),
		);
		// Dorong ke grup pengurus SETELAH respons terkirim: warga tidak perlu
		// menunggu Telegram, dan gagal kirim tidak menggagalkan permohonan.
		after(() =>
			dorong(
				pesanSuratBaru({
					jenis: parsed.data.jenis_surat,
					nama: akun.namaKlaim || akun.email,
					tiket: hasil.nomor_tiket,
				}),
			),
		);
		return NextResponse.json({ data: hasil, error: null }, { status: 201 });
	} catch (e) {
		if (e instanceof WargaTidakDitemukanError) {
			return NextResponse.json(
				{ data: null, error: { code: "NOT_FOUND", message: e.message } },
				{ status: 404 },
			);
		}
		throw e;
	}
}
