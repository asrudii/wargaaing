import { KOLOM_KONTRIBUSI_PUBLIK, NAMA_ANONIM } from "@/lib/schemas/donasi";
import { getAllOpsional, type Row } from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";

/**
 * Layanan Donasi Per Event (PRD-eRTe-Donasi-Per-Event-v1.0).
 *
 * Dua tab, sengaja dipisah (§9.2):
 *  - `donasi`            — kegiatan. Boleh diubah, pakai optimistic lock.
 *  - `donasi_kontribusi` — uang. APPEND-ONLY, koreksi lewat baris balik.
 *
 * Uang donasi TERPISAH dari buku kas (keputusan Udi 2026-09-14, §9.3): tidak
 * ada baris yang pernah ditulis ke tab `kas`, jadi tidak ada dobel-catat.
 *
 * PENTING — tab `kas` sengaja TIDAK disentuh sama sekali. `pastikanTab`
 * early-return kalau tab sudah berisi, dan `append` memetakan lewat NAMA header
 * baris pertama. Jadi menambah kolom ke tab yang sudah hidup akan GAGAL SENYAP
 * (nilai jadi ""), bukan melempar error. Karena itu fitur ini memakai tab baru.
 */

export const TAB_DONASI = "donasi";
export const TAB_KONTRIBUSI = "donasi_kontribusi";

export const DONASI_HEADERS = [
	"id_donasi",
	"id_rt",
	"judul",
	"deskripsi",
	"target",
	"tenggat",
	// Bank dan nomor DIPISAH (25 Sep 2026, dulu satu kolom "rekening_tujuan").
	// Kolomnya diganti nama begini, BUKAN ditambah, supaya tidak ada dua
	// sumber kebenaran yang bisa saling menyimpang. Donasi lama ikut dipindah
	// oleh `scripts/migrasi-rekening-donasi.mjs`.
	"bank_tujuan",
	"nomor_tujuan",
	"kontak_penanggung_jawab",
	"status",
	"dibuat_oleh",
	"dibuat_pada",
	"diperbarui_pada",
];

/**
 * `_id_rt`/`_nama_rt` disimpan di tiap baris kontribusi supaya pemakaian
 * superadmin bisa menyaring tanpa join; kolom ini ditulis server, tidak pernah
 * diterima dari klien (lihat route).
 */
export const KONTRIBUSI_HEADERS = [
	"id_kontribusi",
	"id_donasi",
	"id_rt",
	"tanggal",
	"nominal",
	"kode_unik",
	"nominal_transfer",
	"metode_pembayaran",
	"nama_pemberi",
	"tampilkan_nama",
	"catatan_pemberi",
	"status",
	"catatan_pengurus",
	"diverifikasi_oleh",
	"diverifikasi_pada",
	"bukti_pembayaran",
	"storno_untuk",
	"is_storno",
	"dibuat_oleh",
	"dibuat_pada",
];

export class DonasiNotFoundError extends Error {}
export class DonasiDitutupError extends Error {}
export class DonasiKonflikError extends Error {}
export class KontribusiNotFoundError extends Error {}
export class KontribusiStatusError extends Error {}
export class KontribusiVerifikatorSendiriError extends Error {}
export class KontribusiSudahStornoError extends Error {}

/**
 * Donasi harus DIBUKA dan belum lewat tenggat supaya warga bisa menyatakan
 * donasi (§6.3). Ditulis sebagai fungsi supaya pesannya bisa membedakan
 * "sudah ditutup" dari "sudah lewat tenggat" — dua hal berbeda bagi pengguna.
 */
export function periksaBolehTerimaDonasi(row: Row, today = hariIni()): void {
	if (row.status !== "DIBUKA") {
		throw new DonasiDitutupError("Donasi ini sudah ditutup.");
	}
	if (row.tenggat && row.tenggat < today) {
		throw new DonasiDitutupError("Donasi ini sudah lewat tenggat.");
	}
}

/**
 * Kegiatan milik RT tertentu, atau null. Dipakai jalur warga: warga yang
 * menebak id donasi RT lain harus dapat 404, bukan 403 — keberadaan kegiatan
 * RT lain tidak perlu bocor (§6.4).
 */
export function donasiMilikRt(row: Row, idRt: string): boolean {
	return row.id_rt === idRt;
}

export type DonasiDenganProgres = {
	row: Row;
	/** HANYA kontribusi DIVERIFIKASI. Janji yang belum bayar tidak dihitung. */
	terkumpul: number;
	jumlahKontribusi: number;
	/** 0..100, dijepit — kelebihan tidak menampilkan 120%. */
	persen: number;
	/** true kalau donasi masih DIBUKA dan tenggat belum lewat. */
	bisaTerimaDonasi: boolean;
};

function angka(v: string | undefined): number {
	const n = Number(v ?? 0);
	return Number.isFinite(n) ? n : 0;
}

/** Tanggal hari ini dalam WIB (YYYY-MM-DD) — patokan tenggat & urutan. */
export function hariIni(now = new Date()): string {
	const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
	return wib.toISOString().slice(0, 10);
}

/**
 * Tandai baris yang sudah punya entri balik. Dipakai jalur PENGURUS
 * (listKontribusi di donasi-tulis.ts) DAN jalur warga (§6.7): warga melihat
 * baris aslinya dicoret, bukan hilang.
 *
 * WAJIB dipanggil atas SELURUH baris, sebelum penyaringan apa pun. Himpunan
 * "sudah dikoreksi" dibangun dari `storno_untuk`, dan baris koreksinya ditulis
 * PENGURUS (`aksiKontribusi`, donasi-tulis.ts) — jadi menyaring dulu membuat
 * penanda ini tak pernah ketemu baris aslinya, dan uang yang sudah dikoreksi
 * tampil seperti donasi biasa.
 */
export function tandaiTercoret(rows: Row[]): Row[] {
	const dikoreksi = new Set(
		rows.map((r) => r.storno_untuk).filter((v): v is string => !!v),
	);
	return rows.map((r) =>
		dikoreksi.has(r.id_kontribusi) ? { ...r, _tercoret: "TRUE" } : r,
	);
}

/**
 * Kode unik yang sedang DIPAKAI klaim ber-status MENUNGGU pada satu kegiatan.
 *
 * Kode unik hanya perlu unik selama klaimnya belum diverifikasi: setelah
 * pengurus mencocokkan mutasi, kodenya bebas dipakai lagi. Karena itu daftar
 * ini dibangun dari baris MENUNGGU saja, bukan dari seluruh riwayat — kalau
 * tidak, ruang 900 kode akan habis setelah 900 donasi seumur hidup kegiatan.
 */
export function kodeUnikTerpakai(kontribusi: Row[]): Set<number> {
	const dipakai = new Set<number>();
	for (const k of kontribusi) {
		if (k.status !== "MENUNGGU") continue;
		const n = Number(k.kode_unik);
		if (Number.isInteger(n) && n > 0) dipakai.add(n);
	}
	return dipakai;
}

/**
 * Terkumpul DIHITUNG, tidak disimpan (§5.3) — alasan yang sama dengan saldo kas:
 * menyimpan total = sumber ketidakcocokan dengan buku.
 *
 * Aturan hitung, dan alasannya:
 *  - status DIVERIFIKASI saja. MENUNGGU belum tentu dibayar.
 *  - baris `is_storno` MENGURANGI (entri balik membawa nominal sama).
 *  - baris yang `_tercoret` (sudah ada entri balik) diabaikan, karena entri
 *    baliknya sudah mengurangi. Menghitung keduanya = uang hilang dua kali.
 *  - DITOLAK tidak dihitung.
 */
export function hitungTerkumpul(kontribusi: Row[]): {
	terkumpul: number;
	jumlah: number;
} {
	const dikoreksi = new Set(
		kontribusi.map((k) => k.storno_untuk).filter((v): v is string => !!v),
	);
	let terkumpul = 0;
	let jumlah = 0;
	for (const k of kontribusi) {
		if (k.status !== "DIVERIFIKASI") continue;
		if (dikoreksi.has(k.id_kontribusi)) continue; // sudah diwakili entri balik
		const n = angka(k.nominal);
		if (k.is_storno === "TRUE") terkumpul -= n;
		else terkumpul += n;
		jumlah += 1;
	}
	return { terkumpul: Math.max(0, terkumpul), jumlah };
}

/** Gabungkan kegiatan dengan progres dari kontribusinya. */
function denganProgres(
	donasi: Row[],
	kontribusi: Row[],
): DonasiDenganProgres[] {
	const per = new Map<string, Row[]>();
	for (const k of kontribusi) {
		const arr = per.get(k.id_donasi) ?? [];
		arr.push(k);
		per.set(k.id_donasi, arr);
	}

	const today = hariIni();
	return donasi.map((row) => {
		const { terkumpul, jumlah } = hitungTerkumpul(per.get(row.id_donasi) ?? []);
		const target = angka(row.target);
		return {
			row,
			terkumpul,
			jumlahKontribusi: jumlah,
			persen:
				target > 0 ? Math.min(100, Math.round((terkumpul / target) * 100)) : 0,
			bisaTerimaDonasi:
				row.status === "DIBUKA" && (!row.tenggat || row.tenggat >= today),
		};
	});
}

/**
 * Saring kegiatan milik satu RT lebih dulu, BARU gabungkan dengan progresnya.
 *
 * Urutan ini penting: kalau kontribusi digabung dulu lalu disaring, kontribusi
 * kegiatan RT lain ikut terhitung ke kegiatan yang id-nya kebetulan sama.
 */
function hitungProgresPerRt(
	semua: Row[],
	kontribusi: Row[],
	idRt?: string,
): DonasiDenganProgres[] {
	const milik = idRt ? semua.filter((r) => r.id_rt === idRt) : semua;
	const idKegiatan = new Set(milik.map((r) => r.id_donasi));
	const kontribusiMilik = kontribusi.filter((k) => idKegiatan.has(k.id_donasi));
	return denganProgres(milik, kontribusiMilik);
}

/**
 * Daftar donasi satu RT (atau semua RT untuk superadmin, `idRt` kosong).
 * DIBUKA lebih dulu, lalu yang tenggatnya paling dekat.
 */
export async function listDonasi(
	idRt?: string,
): Promise<DonasiDenganProgres[]> {
	// Tanpa `pastikanTab`: ini jalur BACA, dan `getAllOpsional` sudah menjawab
	// [] untuk tab yang belum ada. Memanggilnya di sini membebani tiap instance
	// serverless baru dengan satu baca Sheets ekstra sebelum baca yang
	// sebenarnya — memo `pastikanTab` hidup per-instance, dan di Vercel
	// instance-nya mati-hidup terus. Tabnya tetap dibuat oleh jalur TULIS.
	const semua = await getAllOpsional(TAB_DONASI);
	const kontribusi = await getAllOpsional(TAB_KONTRIBUSI);

	return urutkanDonasi(hitungProgresPerRt(semua, kontribusi, idRt));
}

/**
 * Mode "Semua RT" (superadmin): donasi dari SEMUA RT dalam satu permintaan.
 *
 * Sebelum ini jalur agregat tidak ada, jadi `withSessionTenant` melempar
 * AggregateModeError dan seluruh modul donasi membalas 422 RT_HARUS_DIPILIH
 * untuk superadmin yang tidak memilih RT — padahal /kas, /keluarga, /warga,
 * /pengaduan, dan /surat semuanya sudah melayani mode itu. Itu yang dilaporkan
 * Udi 21 Sep (`GET /api/v1/donasi` → 422).
 *
 * `opsional=true` karena tab donasi sah belum ada sebelum kegiatan pertama.
 * Tiap baris membawa `_id_rt`/`_nama_rt` dari aggregateFlat.
 */
export async function listDonasiLintasRt(): Promise<DonasiDenganProgres[]> {
	const donasi = await aggregateFlat(TAB_DONASI, undefined, true);
	const kontribusi = await aggregateFlat(TAB_KONTRIBUSI, undefined, true);
	return urutkanDonasi(denganProgres(donasi, kontribusi));
}

/**
 * Satu kegiatan lintas RT (mode "Semua RT"). Dipakai jalur `?id=`.
 * Kembalikan null kalau tidak ada di RT mana pun → route balas 404.
 */
export async function getDonasiLintasRt(
	id: string,
): Promise<DonasiDenganProgres | null> {
	const donasi = await aggregateFlat(TAB_DONASI, undefined, true);
	const row = donasi.find((r) => r.id_donasi === id);
	if (!row) return null;
	const kontribusi = (
		await aggregateFlat(TAB_KONTRIBUSI, undefined, true)
	).filter((k) => k.id_donasi === id);
	return denganProgres([row], kontribusi)[0] ?? null;
}

/**
 * Urutan daftar: DIBUKA dulu, lalu tenggat terdekat, lalu yang terbaru.
 * Dipisah supaya jalur satu-RT dan jalur "Semua RT" tidak bisa menyimpang.
 */
function urutkanDonasi(items: DonasiDenganProgres[]): DonasiDenganProgres[] {
	return items.sort((a, b) => {
		if (a.bisaTerimaDonasi !== b.bisaTerimaDonasi)
			return a.bisaTerimaDonasi ? -1 : 1;
		const ta = a.row.tenggat || "9999-99-99";
		const tb = b.row.tenggat || "9999-99-99";
		if (ta !== tb) return ta.localeCompare(tb);
		return (b.row.dibuat_pada || "").localeCompare(a.row.dibuat_pada || "");
	});
}

/**
 * Satu donasi + progresnya. Dipakai jalur warga (read-only) maupun pengurus.
 * `idRt` kosong = superadmin (boleh lintas RT).
 */
export async function getDonasi(
	id: string,
	idRt?: string,
): Promise<DonasiDenganProgres | null> {
	// Jalur baca — lihat alasan di `listDonasi`.
	const semua = await getAllOpsional(TAB_DONASI);
	const row = semua.find((r) => r.id_donasi === id);
	if (!row) return null;
	if (idRt && !donasiMilikRt(row, idRt)) return null;

	const kontribusi = (await getAllOpsional(TAB_KONTRIBUSI)).filter(
		(k) => k.id_donasi === id,
	);
	return denganProgres([row], kontribusi)[0] ?? null;
}

/**
 * Buang kolom operasional dari baris `donasi` untuk jalur warga.
 * `dibuat_oleh` (email pengurus) dan `id_rt` tidak perlu diketahui warga.
 */
export function proyeksiDonasiPublik(p: DonasiDenganProgres) {
	const { dibuat_oleh, id_rt, ...row } = p.row;
	void dibuat_oleh;
	void id_rt;
	return {
		row,
		terkumpul: p.terkumpul,
		jumlahKontribusi: p.jumlahKontribusi,
		persen: p.persen,
		bisaTerimaDonasi: p.bisaTerimaDonasi,
	};
}

/**
 * Kolom kontribusi untuk jalur warga: daftar putih KOLOM_KONTRIBUSI_PUBLIK, dan
 * nama yang memilih anonim diganti "Hamba Allah" di SINI (server), bukan di UI —
 * nilai asli tidak boleh ikut terserialkan ke payload (§6.6).
 */
export function proyeksiKontribusiPublik(rows: Row[]): Row[] {
	return rows.map((r) => {
		const out: Row = {};
		for (const k of KOLOM_KONTRIBUSI_PUBLIK) {
			if (r[k] !== undefined) out[k] = r[k];
		}
		if (r.tampilkan_nama === "FALSE") out.nama_pemberi = NAMA_ANONIM;
		return out;
	});
}

/**
 * Baris ini milik akun yang sedang login?
 *
 * `dibuat_oleh` = email pemberi dari SESI (bukan input klien), jadi ini
 * perbandingan yang bisa dipercaya. Dipakai jalur "riwayat donasi saya":
 * bentuknya tetap publik (tanpa email di payload), dan kepemilikan dijawab
 * dengan penanda boolean — supaya penanda "punya saya" TIDAK bisa dipakai
 * menebak email warga lain lewat perbandingan string.
 *
 * Dua sisi di-lowercase: email Sheets bisa tersimpan dengan huruf besar, dan
 * `row.dibuat_oleh === email` akan diam-diam menyembunyikan riwayat sendiri.
 */
export function donasiMilikSaya(row: Row, email: string): boolean {
	const punya = (row.dibuat_oleh ?? "").trim().toLowerCase();
	return punya !== "" && punya === email.trim().toLowerCase();
}

/**
 * Kontribusi MILIK SENDIRI, lintas kegiatan, untuk halaman "riwayat donasi
 * saya" (§6.4 jalur baca warga).
 *
 * Semua baris dibaca lalu disaring di sini — bukan lewat query per kegiatan:
 * daftarnya pendek (satu warga, satu RT), dan itu menghindari N pembacaan
 * Sheets yang dihitung kuota 60 baca/menit.
 *
 * Baris yang dikoreksi TIDAK disembunyikan: baris aslinya tetap tampil, dicoret
 * (`_tercoret`), dengan alasan pengurus ditempel sebagai `_catatan_koreksi`.
 * Menyembunyikannya membuat "kenapa donasi saya hilang" tak terjawab.
 *
 * Baris KOREKSINYA sendiri dibuang dari daftar warga — bukan karena ia ditulis
 * pengurus, tapi karena ia ENTRI BALIK: menampilkannya berarti nominal yang sama
 * tampil dua kali (aslinya dicoret + baris baliknya). Karena itu penyaringnya
 * `is_storno`, bukan asumsi tentang siapa penulisnya: pengurus juga berdonasi,
 * dan koreksi atas donasi sendiri membuat `dibuat_oleh` baris balik sama dengan
 * email pemberi — asumsi itu bocor tepat di kasus itu.
 *
 * Tiap baris ditandai `milik_saya` supaya UI tak perlu tahu email.
 */
export async function listKontribusiSaya(email: string): Promise<Row[]> {
	// Jalur baca — lihat alasan di `listDonasi`.
	const [kontribusi, donasi] = await Promise.all([
		getAllOpsional(TAB_KONTRIBUSI),
		getAllOpsional(TAB_DONASI),
	]);
	return susunRiwayatSaya(kontribusi, email, donasi);
}

/**
 * Versi mode "Semua RT" (superadmin tanpa pilih RT). Sama dengan
 * `listKontribusiSaya`, tapi baris dibaca dari seluruh spreadsheet RT — akun
 * pengelola tidak punya satu spreadsheet untuk dibaca.
 */
export async function listKontribusiSayaLintasRt(
	email: string,
): Promise<Row[]> {
	const [kontribusi, donasi] = await Promise.all([
		aggregateFlat(TAB_KONTRIBUSI, undefined, true),
		aggregateFlat(TAB_DONASI, undefined, true),
	]);
	return susunRiwayatSaya(kontribusi, email, donasi);
}

/**
 * Saring SEBELUM proyeksi: `dibuat_oleh` justru dibuang daftar putih, jadi
 * memproyeksikan dulu membuat `donasiMilikSaya` selalu false dan riwayat warga
 * diam-diam kosong.
 *
 * `tandaiTercoret` dan alasannya diambil SEBELUM penyaringan: baris koreksi
 * ditulis PENGURUS (`aksiKontribusi`), jadi ia TIDAK lolos `donasiMilikSaya` —
 * menyaring lebih dulu membuat baris aslinya tak pernah dicoret, dan nominalnya
 * terlihat dua kali di /donasi-saya.
 */
function susunRiwayatSaya(
	rows: Row[],
	email: string,
	donasiRows: Row[] = [],
): Row[] {
	const alasan = catatanKoreksi(rows);
	// Kegiatan yang didonasikan, supaya kartu riwayat tidak cuma menyebut
	// nominal tanpa konteks — dan supaya tujuan transfernya bisa dibaca ulang
	// tanpa kembali ke daftar kegiatan.
	const kegiatan = new Map(
		donasiRows.map((d) => [
			d.id_donasi ?? "",
			{
				judul: d.judul ?? "",
				bank: d.bank_tujuan ?? "",
				nomor: d.nomor_tujuan ?? "",
			},
		]),
	);
	const milik = tandaiTercoret(rows)
		// Baris balik (storno) dibuang lewat JENISNYA, bukan lewat kepemilikan:
		// koreksi atas donasi sendiri ditulis dengan email pemberi, jadi
		// penyaringan kepemilikan saja meloloskannya dan nominalnya tampil dua kali.
		.filter((r) => r.is_storno !== "TRUE" && donasiMilikSaya(r, email))
		.map((r) => {
			// Alasan koreksi ditempel ke baris ASLI yang dicoret: baris stornonya
			// tidak ikut ditampilkan ke warga (itu entri balik, bukan donasinya),
			// jadi tanpa ini warga cuma melihat nominalnya dicoret tanpa penjelasan.
			if (r._tercoret !== "TRUE") return r;
			const catatan = alasan.get(r.id_kontribusi ?? "");
			return catatan ? { ...r, _catatan_koreksi: catatan } : r;
		})
		// Urut SEBELUM proyeksi: `dibuat_pada` dibuang proyeksi publik, jadi
		// pemecah serinya harus dipakai selagi kolomnya masih ada.
		//
		// Kunci utama tetap `tanggal` (tanggal transfer — itu yang dianggap
		// warga sebagai tanggal donasinya), tapi `tanggal` cuma sampai hari:
		// beberapa donasi di HARI YANG SAMA jadi seri, dan urutan seri mengikuti
		// urutan baris Sheets sehingga terlihat acak. `dibuat_pada` (ISO,
		// presisi milidetik) memecahnya jadi "yang paling baru dicatat di atas".
		.sort((a, b) => {
			const hari = (b.tanggal || "").localeCompare(a.tanggal || "");
			if (hari !== 0) return hari;
			return (b.dibuat_pada || "").localeCompare(a.dibuat_pada || "");
		});
	return proyeksiKontribusiPublik(milik).map((r): Row => {
		const k = kegiatan.get(r.id_donasi ?? "");
		return {
			...r,
			milik_saya: "TRUE",
			_judul_donasi: k?.judul ?? "",
			// Hanya untuk baris yang MASIH menunggu: setelah diverifikasi/ditolak
			// tujuan transfer tidak lagi menjadi tindakan apa pun bagi warga.
			_bank_tujuan: r.status === "MENUNGGU" ? (k?.bank ?? "") : "",
			_nomor_tujuan: r.status === "MENUNGGU" ? (k?.nomor ?? "") : "",
		};
	});
}

/**
 * Peta id baris ASLI → alasan koreksi dari baris stornonya.
 *
 * Alasan itu disimpan pengurus di `catatan_pengurus` baris koreksi; jalur warga
 * membuang baris koreksinya, jadi alasannya harus dipindahkan ke baris asli
 * kalau tidak mau hilang.
 */
function catatanKoreksi(rows: Row[]): Map<string, string> {
	const peta = new Map<string, string>();
	for (const r of rows) {
		if (r.is_storno !== "TRUE" || !r.storno_untuk) continue;
		const catatan = (r.catatan_pengurus ?? "").trim();
		if (catatan) peta.set(r.storno_untuk, catatan);
	}
	return peta;
}
