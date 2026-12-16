import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { hashPassword, SANDI_AWAL } from "@/lib/auth/password";
import {
	bolehKelolaAkunEfektif,
	bolehLihatAkunEfektif,
	bolehUbahPeran,
	jangkauanSah,
	targetDapatDibekukan,
	targetUbahPeranSah,
	transisiStatusSah,
} from "@/lib/auth/roles";
import {
	buatAkunBaru,
	deleteUser,
	EmailDipakaiError,
	getRawByEmail,
	listUsers,
	listUsersFresh,
	setUserAccount,
	UsernameDipakaiError,
} from "@/lib/sheets/users";
import { findTenant, listTenants } from "@/lib/tenant/registry";
import { idRtDalamRw, rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * Manajemen akun (§5.2).
 *
 * Dulu route ini dikunci `role === "superadmin"`. Sekarang Ketua/Sekretaris RT
 * boleh masuk — TAPI hanya untuk menyetujui/menolak pendaftar di RT-nya. Yang
 * menjaga bukan UI, melainkan pembatasan FIELD di sini: begitu route dibuka
 * tanpa itu, Ketua bisa mengangkat dirinya sendiri jadi superadmin.
 *
 * Aturan:
 *
 * - Superadmin TANPA id_rt = pengelola aplikasi -> lihat & ubah semua.
 * - Superadmin DENGAN id_rt = pengurus satu RT  -> hanya akun RT-nya.
 * - Ketua/Sekretaris (aktif, ber-id_rt) -> hanya akun RT-nya, dan hanya
 *   WARGA RT-nya (akun pengurus: superadmin, lihat `targetDapatDibekukan`).
 *     - Keduanya  : `status` (`aktif`/`nonaktif`/`ditolak`) + hapus akun.
 *     - Ketua saja: `role` warga <-> sekretaris (tak bisa mengangkat Ketua).
 *   Pendaftar `pending` tetap diputuskan di sini (`aktif`/`ditolak`).
 *
 * Akun tanpa `id_rt` (belum memilih RT saat klaim) hanya dilihat superadmin
 * tanpa RT. Sebelumnya ia terlihat SEMUA pengurus RT, sementara antrean
 * `/pendaftar` menyaring `idRt` ketat — dua aturan untuk satu data, dan
 * akibatnya Ketua RT bisa memutuskan pendaftar yang tak pernah muncul di
 * antreannya (§5.4, temuan A1).
 */

/**
 * Akun yang boleh dilihat/diubah aktor. `null` id_rt = bukan milik RT mana pun.
 *
 * PRECONDITION: pemanggil sudah memastikan `jangkauanSah(role, idRt)` — id_rt
 * kosong hanya sah untuk pengelola aplikasi (superadmin tanpa id_rt). Guard
 * `!aktorIdRt -> true` di bawah ini yang bikin pengurus ber-id_rt kosong
 * melihat semua RT, jadi jangan panggil fungsi ini tanpa guard itu.
 */
function dalamJangkauan(aktorIdRt: string, targetIdRt: string | null) {
	if (!aktorIdRt) return true; // pengelola aplikasi
	return targetIdRt === aktorIdRt;
}

function tolak(code: string, message: string, status = 403): NextResponse {
	return NextResponse.json(
		{ data: null, error: { code, message } },
		{ status },
	);
}

/**
 * Bentuk respons daftar akun. Dipakai GET dan setiap mutasi: respons mutasi
 * WAJIB membawa daftar SEGAR, karena di Vercel refetch setelah tulis bisa
 * mendarat di instance serverless lain yang cache modulnya belum dibatalkan —
 * baris yang sudah dihapus lalu tetap tampil sampai halaman di-reload.
 */
export async function daftarAkun(
	aktorIdRt: string,
	fresh: boolean,
	cakupan?: string[],
) {
	const semua = fresh ? await listUsersFresh() : await listUsers();
	const users = semua.filter((u) =>
		cakupan
			? // Cakupan RW: akun ber-`id_rt` di wilayahnya, TAMBAH akun yang id_rt-nya
				// kosong kalau dia sendiri pengurus RW wilayah itu — kalau tidak,
				// barisnya sendiri hilang dari daftar dan dia "tak ada" di daftarnya.
				(u.idRt && cakupan.includes(u.idRt)) || (!u.idRt && u.role === "rw")
			: dalamJangkauan(aktorIdRt, u.idRt),
	);
	// Pemilih RT hanya berguna bagi pengelola aplikasi; pengurus RT tak boleh
	// memindah akun ke RT lain, jadi daftarnya tidak dikirim ke mereka.
	//
	// `cakupan` juga menutupnya: akun RW memanggil dengan `aktorIdRt` KOSONG,
	// dan tanpa penjagaan ini seluruh registry ikut terkirim — kebocoran nama
	// RT tetangga, walau UI-nya tak merender pemilih itu.
	const rt = !cakupan && !aktorIdRt ? await listTenants() : [];
	return {
		users,
		rt: rt.map((t) => ({ id_rt: t.idRt, nama_rt: t.namaRt, rw: t.rw })),
	};
}

export async function GET() {
	const session = await auth();
	if (!session?.user) return tolak("UNAUTHENTICATED", "Sesi habis.", 401);
	// Lihat ≠ kelola. `rw` boleh MELIHAT akun RT di wilayahnya, tapi tak punya
	// satu pun mutasi (PRD Role RW §5.3) — karena itu guard-nya beda dari
	// PATCH/DELETE di bawah.
	if (!bolehLihatAkunEfektif(session.user.role, session.user.status)) {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Hanya Ketua/Sekretaris RT yang bisa mengelola akun RT-nya.",
		);
	}

	// Pengurus RW: cakupannya himpunan RT yang berbagi `rw` dengannya. Nilai
	// `rw` diambil dari AKUN, tak pernah dari query — kalau dari `?rw=`, akun
	// RW 03 cukup mengirim `?rw=04` dan pagarnya hilang (§2). Daftar kosong
	// = fail-closed, bukan "lihat semua".
	if (session.user.role === "rw") {
		const cakupan = await idRtDalamRw(rwAkunSesi(session.user));
		if (cakupan.length === 0) {
			return tolak(
				"RW_TAK_TERDEFINISI",
				"Wilayah RW akunmu belum terdefinisi. Hubungi pengelola aplikasi.",
			);
		}
		return NextResponse.json({
			data: await daftarAkun("", false, cakupan),
			error: null,
		});
	}

	// Pengurus tanpa id_rt: jangkauannya tak terdefinisi, dan `dalamJangkauan`
	// membacanya sebagai "semua RT". Tolak, jangan tebak.
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return tolak(
			"RT_BELUM_DIPILIH",
			"Akunmu belum terhubung ke RT mana pun. Minta pengelola aplikasi memilihkan RT-mu.",
		);
	}

	return NextResponse.json({
		data: await daftarAkun(session.user.idRt ?? "", false),
		error: null,
	});
}

const patchSchema = z.object({
	email: z.string().email(),
	role: z.enum(["warga", "sekretaris", "ketua", "rw", "superadmin"]).optional(),
	status: z.enum(["pending", "aktif", "nonaktif", "ditolak"]).optional(),
	idKeluargaTerkait: z.string().optional(),
	idRt: z.string().optional(),
});

/**
 * Tambah akun baru — HANYA superadmin.
 *
 * Bukan `bolehKelolaAkunEfektif()`: guard itu juga meloloskan Ketua/Sekretaris
 * RT, dan merekalah yang justru TIDAK boleh memakai jalur ini. Ketua yang bisa
 * membuat akun sendiri bisa membuat akun ber-id_rt apa pun (termasuk RT lain)
 * dan mengangkat dirinya sebagai superadmin lewat `role` — jalur eskalasi yang
 * selama ini ditutup dengan mengunci `role` di PATCH untuk non-superadmin.
 * Membuat akun baru melewati semua kunci itu, jadi gerbangnya peran eksplisit.
 *
 * Superadmin ber-id_rt (pengurus satu RT, lihat catatan modul di atas) hanya
 * boleh membuat akun DI RT-NYA. Tanpa batas itu, pengurus satu RT bisa
 * menanam akun di RT tetangga — dan akun itu muncul di antrean/pendaftar RT
 * yang tidak pernah memintanya.
 *
 * Sandi awal seragam (`SANDI_AWAL`) dan TIDAK dikirim klien: form tidak punya
 * kolom sandi, dan pengurus tidak perlu tahu sandi orang. Peringatan ganti
 * sandi di dashboard yang mendorong pemiliknya mengganti sendiri.
 */
const createSchema = z.object({
	email: z.string().email(),
	nama: z.string().trim().min(3, "Tulis nama lengkap").max(100),
	username: z
		.string()
		.trim()
		.regex(
			/^[A-Za-z0-9._]{3,30}$/,
			"Username 3–30 huruf, boleh huruf/angka/titik/garis bawah",
		),
	role: z
		.enum(["warga", "sekretaris", "ketua", "rw", "superadmin"])
		.default("warga"),
	idRt: z.string().optional(),
});

export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) return tolak("UNAUTHENTICATED", "Sesi habis.", 401);
	if (session.user.role !== "superadmin" || session.user.status !== "aktif") {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Hanya pengelola aplikasi yang bisa menambah akun.",
		);
	}

	const parsed = createSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const aktorIdRt = session.user.idRt ?? "";
	const { email, nama, username, role } = parsed.data;

	// Pengurus ber-id_rt tidak boleh menanam akun di RT lain, dan tidak boleh
	// membuat akun tanpa RT (akun itu tak bisa membuka data apa pun, dan
	// penyebabnya tak kelihatan dari UI).
	if (aktorIdRt) {
		if (parsed.data.idRt && parsed.data.idRt !== aktorIdRt) {
			return tolak(
				"BUKAN_KEWENANGAN",
				"Kamu tidak bisa membuat akun di RT lain.",
			);
		}
		if (role === "superadmin") {
			return tolak(
				"BUKAN_KEWENANGAN",
				"Hanya pengelola aplikasi yang bisa membuat akun superadmin baru.",
			);
		}
	}

	// Peran yang wilayahnya BUKAN satu RT tidak boleh diberi `id_rt`:
	//
	// - `rw` adalah pengawas RW — wilayahnya semua RT anggotanya (§4 PRD Role
	//   RW: "Tidak punya id_rt ... wilayahnya rw"). Kalau diberi `id_rt`, ia
	//   berhenti jadi pengawas RW dan tampak sebagai pengurus satu RT.
	// - `superadmin` tanpa `id_rt` mengelola aplikasi lintas RT.
	//
	// UI sudah tidak mengirim RT untuk kedua peran itu, tapi permintaan bisa
	// datang dari luar UI — jadi pagarnya di sini, bukan di klien.
	const peranTanpaRt = role === "rw" || (role === "superadmin" && !aktorIdRt);
	const idRt = peranTanpaRt ? "" : (parsed.data.idRt ?? aktorIdRt ?? "");
	// RT tujuan wajib ada di registry: id_rt ngawur = akun tak bisa membuka data
	// apa pun (resolveSessionTenant melempar), dan penyebabnya tak kelihatan.
	if (idRt && !(await findTenant(idRt))) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_TIDAK_DIKENAL",
					message: `RT "${idRt}" tidak ada di registry.`,
				},
			},
			{ status: 422 },
		);
	}

	try {
		await buatAkunBaru({
			email,
			nama,
			username,
			kataSandiHash: hashPassword(SANDI_AWAL),
			role,
			idRt: idRt || null,
			actorEmail: session.user.email,
		});
	} catch (e) {
		if (e instanceof EmailDipakaiError || e instanceof UsernameDipakaiError) {
			return NextResponse.json(
				{ data: null, error: { code: "DIPAKAI", message: e.message } },
				{ status: 409 },
			);
		}
		throw e;
	}

	return NextResponse.json({
		data: await daftarAkun(aktorIdRt, true),
		error: null,
	});
}

export async function PATCH(req: Request) {
	const session = await auth();
	if (!session?.user) return tolak("UNAUTHENTICATED", "Sesi habis.", 401);
	if (!bolehKelolaAkunEfektif(session.user.role, session.user.status)) {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Hanya Ketua/Sekretaris RT yang bisa mengelola akun RT-nya.",
		);
	}
	// Pengurus tanpa id_rt: jangkauannya tak terdefinisi, dan `dalamJangkauan`
	// membacanya sebagai "semua RT". Tolak, jangan tebak.
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return tolak(
			"RT_BELUM_DIPILIH",
			"Akunmu belum terhubung ke RT mana pun. Minta pengelola aplikasi memilihkan RT-mu.",
		);
	}

	const parsed = patchSchema.safeParse(await req.json());
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const superadmin = session.user.role === "superadmin";
	const { email, ...patch } = parsed.data;

	// Guard: a superadmin can't strip their own access and lock everyone out.
	if (
		email.toLowerCase() === session.user.email.toLowerCase() &&
		(patch.status === "ditolak" || (patch.role && patch.role !== "superadmin"))
	) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "SELF_LOCKOUT",
					message: "Tidak bisa menurunkan akun sendiri.",
				},
			},
			{ status: 400 },
		);
	}

	// Ketua/Sekretaris tak boleh menyentuh RT atau data keluarga — itu
	// kewenangan superadmin, dan cek ini dilakukan atas FIELD, sebelum target
	// dibaca, supaya pesannya tak membocorkan keberadaan akun RT lain.
	if (!superadmin && (patch.idRt ?? patch.idKeluargaTerkait)) {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Kamu tidak bisa mengubah RT atau data keluarga akun.",
		);
	}
	// Peran: hanya Ketua, dan hanya ke arah warga <-> sekretaris.
	if (!superadmin && patch.role !== undefined) {
		if (!bolehUbahPeran(session.user.role)) {
			return tolak(
				"BUKAN_KEWENANGAN",
				"Hanya Ketua RT yang bisa mengubah peran akun.",
			);
		}
		if (!targetUbahPeranSah(patch.role)) {
			return tolak(
				"PERAN_DILARANG",
				"Hanya peran Warga dan Sekretaris yang bisa ditetapkan pengurus RT. Mengangkat Ketua dilakukan pengelola aplikasi.",
			);
		}
	}

	const aktorIdRt = session.user.idRt ?? "";
	const target = await getRawByEmail(email);
	if (!target) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND", message: "Akun tak ada." } },
			{ status: 404 },
		);
	}
	if (!dalamJangkauan(aktorIdRt, target.idRt)) {
		return tolak("BUKAN_KEWENANGAN", "Akun ini bukan warga RT kamu.");
	}

	if (!superadmin) {
		const diriSendiri = target.email === session.user.email.toLowerCase();

		// Sumbu PERAN: target warga ATAU sekretaris. Sekretaris ikut supaya
		// Ketua yang mengangkat Sekretaris masih bisa menurunkannya lagi —
		// tanpa itu pengangkatan jadi satu arah, pemulihannya lewat superadmin.
		if (patch.role !== undefined && !targetUbahPeranSah(target.role)) {
			return tolak(
				"TARGET_PENGURUS",
				"Akun pengurus hanya bisa diubah perannya oleh superadmin.",
			);
		}

		// Sumbu STATUS: target WARGA saja. Akun pengurus tetap milik superadmin
		// — Ketua yang membekukan Sekretarisnya sendiri meninggalkan RT tanpa
		// pengurus, dan tak ada jalur pemulihan dari dalam RT.
		if (patch.status !== undefined && !targetDapatDibekukan(target.role)) {
			return tolak(
				"TARGET_PENGURUS",
				"Akun pengurus hanya bisa diubah oleh superadmin.",
			);
		}

		// Transisi harus sah dari status SEKARANG. `ditolak` cuma sah dari
		// `pending` — membekukan warga aktif dengan `ditolak` membuat dia
		// melihat "pendaftaranmu ditolak" padahal ia sudah lama jadi warga.
		if (
			patch.status !== undefined &&
			!transisiStatusSah(target.status, patch.status)
		) {
			return tolak(
				"STATUS_TIDAK_VALID",
				`Status tidak bisa diubah dari "${target.status}" ke "${patch.status}".`,
			);
		}

		// Tak boleh mengunci diri sendiri: Ketua yang menonaktifkan akunnya
		// sendiri meninggalkan RT tanpa pengurus, dan tak ada yang bisa
		// membatalkan dari dalam.
		if (diriSendiri && patch.status === "nonaktif") {
			return tolak(
				"SELF_LOCKOUT",
				"Tidak bisa menonaktifkan akun sendiri.",
				400,
			);
		}
	}

	// Pengurus RT tak boleh melempar akun ke RT lain.
	if (aktorIdRt && patch.idRt && patch.idRt !== aktorIdRt) {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Kamu tidak bisa memindah akun ke RT lain.",
		);
	}

	// RT tujuan wajib ada di registry: id_rt ngawur = akun tak bisa membuka data
	// apa pun (resolveSessionTenant melempar), dan penyebabnya tak kelihatan.
	if (patch.idRt && !(await findTenant(patch.idRt))) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_TIDAK_DIKENAL",
					message: `RT "${patch.idRt}" tidak ada di registry.`,
				},
			},
			{ status: 422 },
		);
	}

	await setUserAccount(email, patch, session.user.email);
	return NextResponse.json({
		data: await daftarAkun(aktorIdRt, true),
		error: null,
	});
}

const deleteSchema = z.object({
	email: z.string().email(),
});

export async function DELETE(req: Request) {
	const session = await auth();
	if (!session?.user) return tolak("UNAUTHENTICATED", "Sesi habis.", 401);
	// Superadmin hapus siapa saja; Ketua/Sekretaris hanya WARGA RT-nya.
	// Akun pengurus tetap superadmin saja — menghapus akun Ketua dari dalam RT
	// meninggalkan RT tanpa pengurus, dan tak ada jalur pemulihan di aplikasi.
	if (!bolehKelolaAkunEfektif(session.user.role, session.user.status)) {
		return tolak(
			"BUKAN_KEWENANGAN",
			"Hanya Ketua/Sekretaris RT yang bisa menghapus akun RT-nya.",
		);
	}
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return tolak(
			"RT_BELUM_DIPILIH",
			"Akunmu belum terhubung ke RT mana pun. Minta pengelola aplikasi memilihkan RT-mu.",
		);
	}

	const parsed = deleteSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}

	const { email } = parsed.data;

	// Guard: can't delete your own account.
	if (email.toLowerCase() === session.user.email.toLowerCase()) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "SELF_DELETE",
					message: "Tidak bisa menghapus akun sendiri.",
				},
			},
			{ status: 400 },
		);
	}

	const aktorIdRt = session.user.idRt ?? "";
	const target = await getRawByEmail(email);
	if (!target) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND", message: "Akun tak ada." } },
			{ status: 404 },
		);
	}
	if (!dalamJangkauan(aktorIdRt, target.idRt)) {
		return tolak("BUKAN_KEWENANGAN", "Akun ini bukan warga RT kamu.");
	}
	// Pengurus RT hanya boleh menghapus WARGA. Akun pengurus (termasuk dirinya
	// sendiri) tetap superadmin. Penghapusan tidak bisa di-undo.
	if (
		session.user.role !== "superadmin" &&
		!targetDapatDibekukan(target.role)
	) {
		return tolak(
			"TARGET_PENGURUS",
			"Akun pengurus hanya bisa dihapus oleh superadmin.",
		);
	}

	const ok = await deleteUser(email);
	if (!ok) {
		return NextResponse.json(
			{ data: null, error: { code: "NOT_FOUND" } },
			{ status: 404 },
		);
	}
	return NextResponse.json({
		data: await daftarAkun(aktorIdRt, true),
		error: null,
	});
}
