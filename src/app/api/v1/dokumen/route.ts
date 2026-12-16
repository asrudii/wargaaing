import { NextResponse } from "next/server";
import { ulid } from "ulid";
import { auth } from "@/lib/auth";
import { bolehKelolaDokumenEfektif } from "@/lib/auth/roles";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
	bersihkanNamaBerkas,
	dokumenCreateSchema,
	EKSTENSI_TIPE,
	MAKS_DOKUMEN_PER_RT,
	MAKS_UKURAN_BERKAS,
	terlihatTanpaAkun,
	TIPE_DIIZINKAN,
	tipeDariMagicBytes,
} from "@/lib/schemas/dokumen";
import {
	catatDokumen,
	getDokumen,
	kePublik,
	listDokumen,
	nonaktifkanDokumen,
	nonaktifkanDokumenSemuaRt,
	totalUkuranSemuaRt,
	totalUkuranDari,
} from "@/lib/services/dokumen";
import { kunciObjek, simpanPut, simpanSiap } from "@/lib/simpan/client";
import { isAggregateMode } from "@/lib/tenant/active";
import { currentTenant } from "@/lib/tenant/context";
import { publicRouteLintasRt } from "@/lib/tenant/public-route";
import {
	withSessionTenant,
} from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/** Bentuk galat seragam, ikut pola route lain (donasi/kas). */
const err = (code: string, message: string, status: number) =>
	NextResponse.json({ data: null, error: { code, message } }, { status });

/**
 * Hanya dokumen yang boleh dilihat TANPA akun.
 *
 * Ditulis sebagai deklarasi `function` (bukan `const`) supaya ter-hoist: jalur
 * tamu di `GET` memakainya sebelum baris ini terbaca saat runtime.
 */
function saringPublik<T extends { visibilitas: string }>(semua: T[]): T[] {
	return semua.filter((d) => terlihatTanpaAkun(d.visibilitas));
}

/** Kuota untuk jalur publik — tamu tak perlu tahu angka asli RT. */
const kuotaNol = () => ({ jumlah: 0, bytes: 0, maksJumlah: MAKS_DOKUMEN_PER_RT });

/**
 * GET /api/v1/dokumen — daftar dokumen RT yang sedang dilayani.
 *
 * Warga melihat HANYA dokumen `visibilitas: warga`; pengurus melihat semuanya
 * (§6). Proyeksi publik selalu dipakai untuk warga supaya kunci objek dan
 * email pengurus tidak pernah keluar dari server.
 *
 * Dokumen SHARED lintas RT (keputusan Udi 2026-09-28), jadi jalur ini TIDAK
 * memilih RT sama sekali: seluruh tab `dokumen` dibaca lalu disaring menurut
 * visibilitas. Tidak ada lagi `withViewTenant` di sini — dulu ia melempar
 * AggregateModeError → 422 "Pilih RT spesifik..." untuk superadmin, dan itu
 * yang terasa seperti "filter per RT" bagi pengurus.
 */
export async function GET(req: Request) {
	const session = await auth();
	// TANPA SESI: hanya dokumen `publik`.
	//
	// Dokumen SHARED lintas RT (keputusan Udi 2026-09-28), jadi tamu TIDAK
	// lagi wajib menyebut `?rt=`. Dulu tanpa slug dibalas 400 TANPA_RT dan
	// halaman publik memaksa memilih RT lebih dulu — itu "filter per RT" yang
	// Udi minta dibuang. Sekarang seluruh tab dibaca dan disaring `publik`,
	// dengan `?rt=` tetap DIHORMATI bila ada supaya tautan/uji lama tak pecah.
	if (!session?.user) {
		// `?rt=` TIDAK lagi wajib dan TIDAK dipakai menyaring — dokumen shared,
		// jadi seluruh tab dibaca dan disaring `publik`. Dulu tanpa slug dibalas
		// 400 TANPA_RT dan halaman publik memaksa memilih RT lebih dulu; itulah
		// "filter per RT" yang Udi minta dibuang 2026-09-28.
		//
		// `?rt=` dari tautan lama DITERIMA tapi diabaikan: tab `dokumen` sekarang
		// GLOBAL di sheet management, jadi tidak ada konteks tenant yang perlu
		// dipasang untuk membacanya.

		// `publicRouteLintasRt`, BUKAN `publicRoute`: pagar yang satunya menolak
		// permintaan tanpa `?rt=` dengan 422 RT_WAJIB_DIPILIH — dan itu memang
		// benar untuk route yang menulis per RT. Daftar dokumen dibaca bersama
		// lintas RT, jadi tidak ada RT yang perlu ditebak.
		//
		// `?rt=` masih diterima demi tautan lama tapi TIDAK dipakai menyaring
		// apa pun: sejak tab `dokumen` jadi GLOBAL di sheet management, daftarnya
		// sudah sama untuk semua orang.
		return publicRouteLintasRt(async () => {
			const semua = await listDokumen();
			return NextResponse.json({
				data: {
					dokumen: saringPublik(semua).map(kePublik),
					kuota: kuotaNol(),
					bolehKelola: false,
					tanpaAkun: true,
				},
				error: null,
			});
		});
	}

	if (session.user.status !== "aktif") {
		return err(
			"AKUN_BELUM_AKTIF",
			"Akunmu belum aktif. Hubungi pengurus RT.",
			403,
		);
	}

	const bolehLihatPengurus = bolehKelolaDokumenEfektif(
		session.user.role,
		session.user.status,
	);

	// Saring visibilitas. Aturan aksesnya TIGA tingkat, bukan dua:
	//   pengurus -> semua
	//   warga    -> publik + warga (dokumen internal `pengurus` disembunyikan)
	//   tamu     -> hanya `publik` (ditangani jalur publik di atas)
	//
	// PENTING: `saringPublik` sengaja berupa deklarasi `function`, BUKAN
	// `const` seperti sebelumnya. Deklarasi fungsi di-hoist sehingga jalur
	// tamu (yang berada LEBIH AWAL di berkas ini) aman memanggilnya; versi
	// `const` melempar "Cannot access before initialization".
	const saring = (semua: Awaited<ReturnType<typeof listDokumen>>) =>
		bolehLihatPengurus
			? semua
			: semua.filter((d) => d.visibilitas !== "pengurus");

	// Dokumen SHARED lintas RT (keputusan Udi 2026-09-28): TIDAK ADA mode
	// agregat / pemilihan RT di sini. Sebelumnya jalur ini memakai
	// `withViewTenant`, yang untuk superadmin tanpa `?rt=` melempar
	// AggregateModeError → 422 "Pilih RT spesifik untuk melihat dokumen."
	// Itu yang membuat pengurus RW/RT merasa ada filter per RT. Sekarang
	// semua pengurus melihat daftar yang sama tanpa perlu memilih RT.
	//
	// Konteks tenant tetap dipasang oleh `publicRoute`/`resolvePublicTenant`
	// di lapisan atas untuk kebutuhan kredensial Sheets, jadi di sini cukup
	// membaca seluruh tab `dokumen` dan menyaring visibilitasnya.
	const semua = await listDokumen();
	const kuota = totalUkuranDari(semua);

	return NextResponse.json({
		data: {
			dokumen: saring(semua).map(kePublik),
			kuota: {
				jumlah: kuota.jumlah,
				bytes: kuota.bytes,
				maksJumlah: MAKS_DOKUMEN_PER_RT,
			},
			// Klien memakai ini untuk menampilkan tombol unggah/hapus.
			bolehKelola: bolehLihatPengurus,
			tanpaAkun: false,
		},
		error: null,
	});
}

/**
 * POST /api/v1/dokumen — unggah dokumen baru (pengurus efektif saja).
 *
 * Body = multipart/form-data: `berkas` + judul/deskripsi/kategori/visibilitas.
 *
 * Urutan pemeriksaan SENGAJA dari yang termurah: rate limit → peran → ukuran →
 * magic bytes → tulis objek → catat Sheets. Tipe berkas dipercaya dari MAGIC BYTES,
 * bukan dari `Content-Type` yang dikirim klien (§7 aturan 1 & 8).
 */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) return err("UNAUTHENTICATED", "Belum masuk.", 401);
	if (session.user.status !== "aktif") {
		return err(
			"AKUN_BELUM_AKTIF",
			"Akunmu belum aktif. Hubungi pengurus RT.",
			403,
		);
	}
	// §7 aturan 4: unggah hanya pengurus efektif (peran + status aktif).
	if (!bolehKelolaDokumenEfektif(session.user.role, session.user.status)) {
		return err(
			"BUKAN_PENGURUS",
			"Hanya pengurus RT yang boleh mengunggah dokumen.",
			403,
		);
	}
	if (!simpanSiap()) {
		return err(
			"PENYIMPANAN_MATI",
			"Penyimpanan berkas belum dikonfigurasi.",
			503,
		);
	}

	// §7 aturan 6: batasi 20 unggahan/jam per pengurus.
	const rl = rateLimit(
		`dokumen-unggah:${session.user.email ?? clientIp(req)}`,
		20,
		60 * 60 * 1000,
	);
	if (!rl.ok) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "TERLALU_SERING",
					message: `Terlalu banyak unggahan. Coba lagi dalam ${Math.ceil(rl.retryAfter / 60)} menit.`,
				},
			},
			{ status: 429, headers: { "retry-after": String(rl.retryAfter) } },
		);
	}

	const form = await req.formData().catch(() => null);
	if (!form) return err("BODY_TIDAK_VALID", "Unggahan tidak terbaca.", 400);

	const berkas = form.get("berkas");
	if (!(berkas instanceof File))
		return err("BERKAS_KOSONG", "Berkas belum dipilih.", 400);

	// §7 aturan 2: batas ukuran diperiksa SEBELUM membaca isi ke memori.
	if (berkas.size > MAKS_UKURAN_BERKAS) {
		return err(
			"BERKAS_TERLALU_BESAR",
			`Ukuran maksimal ${Math.round(MAKS_UKURAN_BERKAS / 1024 / 1024)} MB.`,
			413,
		);
	}
	if (berkas.size === 0) return err("BERKAS_KOSONG", "Berkas kosong.", 400);

	const parsed = dokumenCreateSchema.safeParse({
		judul: form.get("judul") ?? "",
		deskripsi: form.get("deskripsi") ?? "",
		kategori: form.get("kategori") ?? "",
		visibilitas: form.get("visibilitas") ?? "",
	});
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "VALIDASI_GAGAL",
					message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
				},
			},
			{ status: 400 },
		);
	}

	const isi = new Uint8Array(await berkas.arrayBuffer());

	// §7 aturan 1 & 8: tipe ditentukan dari isi, bukan dari nama/header klien.
	const tipeAsli = tipeDariMagicBytes(isi.slice(0, 8));
	if (!tipeAsli || !TIPE_DIIZINKAN.includes(tipeAsli)) {
		return err(
			"TIPE_TIDAK_DIIZINKAN",
			"Hanya PDF, JPG, atau PNG. Tipe berkas diperiksa dari isinya, bukan namanya.",
			415,
		);
	}

	return withSessionTenant(req, async () => {
		// RT dari TENANT AKTIF. Dulu di sini WAJIB menyebut RT spesifik
		// (`?rt=`) dan mode "Semua RT" ditolak 422 RT_HARUS_DIPILIH — itu
		// "filter per RT" yang Udi minta dibuang 2026-09-28: "itu dokumen
		// shared dokumen. semua pengurus boleh manage... termasuk ketua
		// RW/RT". Akibatnya ketua RW tanpa id_rt TIDAK BISA mengunggah sama
		// sekali; dialognya pun menyuruh memilih RT padahal dokumennya milik
		// bersama. Sekarang mode "Semua RT" diterima: `catatDokumen` menulis ke
		// tab GLOBAL di sheet management lewat `runWithRegistry`, jadi tak ada
		// RT yang perlu dipilih lebih dulu.
		const idRt = currentTenant().idRt;
		// Cakupan jamak (`_all` = superadmin, `_rw` = pengurus RW, kosong) =
		// pemilik tanpa RT tunggal. Barisnya tetap dicatat; kolom `id_rt`-nya
		// dikosongkan sebagai jejak audit.
		//
		// BUG LAMA: di sini hanya `!idRt || idRt === ALL_SLUG` yang dicek,
		// sehingga `_rw` lolos sebagai RT biasa dan tersimpan sebagai
		// `id_rt="_rw"`. Akibatnya `getDokumenSemuaRt` memanggil
		// `findTenant("_rw")` → null → SETIAP unduh & hapus dokumen unggahan
		// pengurus RW dijawab 404. Pakai `isAggregateMode` supaya DAFTAR slug
		// agregat tidak pernah lagi ditulis ulang di call-site.
		const agregat = await isAggregateMode(idRt);

		// §7 aturan 9: batas jumlah dokumen aktif. Sejak tab `dokumen` jadi
		// GLOBAL, kuota selalu dihitung atas satu tab yang sama — dulu bercabang
		// (agregat vs per-RT) karena tiap RT punya tab sendiri.
		const kuota = await totalUkuranSemuaRt();
		if (kuota.jumlah >= MAKS_DOKUMEN_PER_RT) {
			return err(
				"KUOTA_DOKUMEN_PENUH",
				`Batas ${MAKS_DOKUMEN_PER_RT} dokumen sudah tercapai. Nonaktifkan dokumen lama dulu.`,
				409,
			);
		}

		// Nama objek dibangkitkan di catatDokumen (ULID), jadi nama asli hanya
		// untuk tampilan (§7 aturan 3).
		const namaTampil = bersihkanNamaBerkas(berkas.name);

		// Kunci objek dibangkitkan SEKALI di sini, lalu dipakai untuk menulis
		// objek DAN dicatat ke Sheets. Kalau dibangkitkan dua kali (dulu begitu),
		// objek tersimpan di kunci pertama sementara metadata menunjuk kunci
		// kedua — setiap unduhan jadi 410 tanpa error saat unggah. Karena itu
		// `catatDokumen` menerima `idDokumen` dari pemanggil.
		const idDokumen = ulid();
		const ext = EKSTENSI_TIPE[tipeAsli];
		// Mode agregat tidak punya id_rt tunggal — dan memang tidak butuh:
		// `catatDokumen` menyimpan idRt sebagai KOLOM jejak audit, bukan
		// pemilih tab, sementara `kunciObjek` cuma butuh awalan yang stabil.
		// Dulu mode ini ditolak 422 RT_HARUS_DIPILIH sebelum sampai ke sini.
		const idRtBaris = agregat ? "" : idRt;
		const kunci = kunciObjek(idRtBaris, idDokumen, ext);

		try {
			await simpanPut(kunci, isi, tipeAsli);
		} catch (e) {
			return err(
				"GAGAL_SIMPAN",
				`Gagal menyimpan berkas: ${(e as Error).message}`,
				502,
			);
		}

		// Biner aman di penyimpanan. Kalau langkah ini gagal, objek jadi yatim (tidak
		// terlihat warga) — dan itu kegagalan yang bisa diterima.
		await catatDokumen({
			idDokumen,
			kunciObjek: kunci,
			idRt: idRtBaris,
			judul: parsed.data.judul,
			deskripsi: parsed.data.deskripsi,
			kategori: parsed.data.kategori,
			visibilitas: parsed.data.visibilitas,
			namaFile: namaTampil,
			tipeFile: tipeAsli,
			ukuranBytes: isi.byteLength,
			diunggahOleh: session.user.email ?? "",
		});

		return NextResponse.json(
			{ data: { idDokumen }, error: null },
			{ status: 201 },
		);
	});
}

/**
 * DELETE /api/v1/dokumen?id=<id> — nonaktifkan (soft delete).
 *
 * Objek di penyimpanan SENGAJA tidak dihapus (§9 keputusan 5): salah hapus masih bisa
 * dipulihkan. Pembersihan blob sungguhan jadi tugas terpisah.
 */
export async function DELETE(req: Request) {
	const session = await auth();
	if (!session?.user) return err("UNAUTHENTICATED", "Belum masuk.", 401);
	if (session.user.status !== "aktif") {
		return err(
			"AKUN_BELUM_AKTIF",
			"Akunmu belum aktif. Hubungi pengurus RT.",
			403,
		);
	}
	if (!bolehKelolaDokumenEfektif(session.user.role, session.user.status)) {
		return err(
			"BUKAN_PENGURUS",
			"Hanya pengurus RT yang boleh menghapus dokumen.",
			403,
		);
	}

	const id = new URL(req.url).searchParams.get("id")?.trim();
	if (!id) return err("ID_KOSONG", "Dokumen tidak disebutkan.", 400);

	return withSessionTenant(req, async () => {
		// Dokumen SHARED lintas RT (keputusan Udi 2026-09-28): pengurus mana pun
		// — termasuk ketua RW tanpa id_rt — boleh menonaktifkan dokumen siapa
		// pun. Tidak ada lagi "RT spesifik" maupun pencarian RT pemilik baris,
		// karena tab `dokumen` sekarang GLOBAL di sheet management.
		const terhapus = await nonaktifkanDokumenSemuaRt(id);
		if (!terhapus)
			return err("TIDAK_DITEMUKAN", "Dokumen tidak ada.", 404);
		return NextResponse.json({ data: { idDokumen: id }, error: null });
	});
}
