import { NextResponse } from "next/server";
import { daftarAkun } from "@/app/api/v1/users/route";
import { auth } from "@/lib/auth";
import { bolehApproveEfektif, jangkauanSah } from "@/lib/auth/roles";
import { keputusanRegistrasiSchema } from "@/lib/schemas/registrasi";
import {
	KlaimTidakValidError,
	listRegistrasiPendingFresh,
	listRegistrasiPendingSegar,
	listUsers,
	setujuiRegistrasi,
	tolakRegistrasi,
} from "@/lib/services/registrasi";

export const runtime = "nodejs";

/** GET /api/v1/registrasi — antrean registrasi warga + data klaim. */
export async function GET() {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!bolehApproveEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya Ketua/Sekretaris RT yang bisa memutuskan.",
				},
			},
			{ status: 403 },
		);
	}
	// Pengurus tanpa id_rt: `listRegistrasiPending()` membaca id_rt kosong
	// sebagai "semua RT", jadi ia bisa memutuskan pendaftar RT lain.
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_BELUM_DIPILIH",
					message: "Akunmu belum terhubung ke RT mana pun.",
				},
			},
			{ status: 403 },
		);
	}
	// SEGAR, bukan lewat cache 60 s. Antrean ini adalah daftar kerja pengurus:
	// menampilkan pendaftar yang sudah disetujui membuat mereka mengira
	// keputusannya tidak tersimpan, lalu menyetujui ulang (dan ditolak server
	// dengan "sudah diputuskan"). Satu pembacaan Sheets per kunjungan halaman
	// jauh lebih murah daripada keputusan ganda.
	const data = await listRegistrasiPendingSegar(
		session.user.role === "superadmin" ? null : session.user.idRt,
	);
	return NextResponse.json({ data, error: null });
}

/** PATCH /api/v1/registrasi — Ketua RT menyetujui / menolak satu registrasi. */
export async function PATCH(req: Request) {
	const session = await auth();
	// Guard dipecah seperti GET: sesi mati = 401 (interceptor redirect ke
	// /masuk), role kurang = 403 + pesan. Gabungan membuat sesi basi tampak
	// seperti "dilarang" — replay curl kemarin nyangkut di sini.
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!bolehApproveEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya Ketua/Sekretaris RT yang bisa memutuskan.",
				},
			},
			{ status: 403 },
		);
	}
	// Pengurus tanpa id_rt: `listRegistrasiPending()` membaca id_rt kosong
	// sebagai "semua RT", jadi ia bisa memutuskan pendaftar RT lain.
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_BELUM_DIPILIH",
					message: "Akunmu belum terhubung ke RT mana pun.",
				},
			},
			{ status: 403 },
		);
	}

	const parsed = keputusanRegistrasiSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	// Ketua tidak boleh menyetujui registrasinya sendiri: approval harus datang
	// dari orang lain, kalau tidak pintu approval jadi hiasan.
	if (parsed.data.email.toLowerCase() === session?.user.email.toLowerCase()) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "SELF_APPROVAL",
					message: "Tidak bisa memutuskan registrasi akun sendiri.",
				},
			},
			{ status: 400 },
		);
	}

	// Ketua/sekretaris hanya memutuskan pendaftar RT-nya sendiri (bug: dulu
	// antrean lintas RT terlihat & bisa diapprove). Superadmin bebas RT, tapi
	// tetap tidak boleh memutuskan saat statusnya sendiri non-aktif — kalau
	// kolom `status` superadmin diubah manual, ia tak boleh mengangkat diri.
	if (session.user.role !== "superadmin") {
		const target = (await listUsers()).find(
			(u) => u.email === parsed.data.email.toLowerCase(),
		);
		if (!target || target.idRt !== session.user.idRt) {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "FORBIDDEN",
						message: "Pendaftar ini bukan warga RT kamu.",
					},
				},
				{ status: 403 },
			);
		}
		// Pintu kedua: guard lama hanya memeriksa `idRt`, jadi pengurus RT
		// bisa (1) mendemosikan pengurus lain di RT-nya lewat keputusan
		// "aktif" — service dulu menulis `role: "warga"` — dan (2)
		// melumpuhkan pengurus aktif lewat keputusan "ditolak". Keduanya
		// melanggar §4 non-goals, keduanya senyap di UI.
		if (target.role !== "warga") {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "TARGET_PENGURUS",
						message: "Akun pengurus hanya bisa diputuskan superadmin.",
					},
				},
				{ status: 403 },
			);
		}
		if (target.status !== "pending") {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "STATUS_TIDAK_VALID",
						message:
							"Akun ini sudah diputuskan sebelumnya. Hanya superadmin yang bisa mengubahnya lagi.",
					},
				},
				{ status: 403 },
			);
		}
	}

	try {
		const actor = session?.user.email ?? "";
		const updated =
			parsed.data.keputusan === "aktif"
				? await setujuiRegistrasi(parsed.data.email, actor)
				: await tolakRegistrasi(parsed.data.email, actor);
		// Kembalikan antrean segar (bypass cache) sebagai data: GET sesudah
		// ini bisa disajikan snapshot lama dan baris barusan diputuskan
		// "nyangkut" di UI sampai TTL habis. Klien set langsung dari sini.
		const sisa = await listRegistrasiPendingFresh(
			session.user.role === "superadmin" ? null : session.user.idRt,
		);
		// Halaman Akun membaca cache user yang sama; ikutkan daftar SEGAR-nya
		// supaya akun yang baru disetujui tidak tetap tampil "pending" sampai
		// reload (refetch bisa mendarat di instance dengan snapshot lama).
		// Hanya superadmin: /akun redirect peran lain, jadi tak perlu dibaca.
		const akun =
			session.user.role === "superadmin"
				? await daftarAkun(session.user.idRt ?? "", true)
				: undefined;
		return NextResponse.json({
			data: { updated, antrean: sisa, ...(akun ? { users: akun.users } : {}) },
			error: null,
		});
	} catch (e) {
		if (e instanceof KlaimTidakValidError) {
			return NextResponse.json(
				{
					data: null,
					error: { code: "KLAIM_TIDAK_VALID", message: e.message },
				},
				{ status: 409 },
			);
		}
		throw e;
	}
}
