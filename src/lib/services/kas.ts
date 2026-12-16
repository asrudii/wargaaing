import { ulid } from "ulid";
import { invalidate } from "@/lib/cache";
import {
	type FilterKas,
	JENIS_KAS,
	KATEGORI_KAS,
	type KasCreateInput,
} from "@/lib/schemas/kas";
import {
	append,
	getAllOpsional,
	pastikanTab,
	type Row,
} from "@/lib/sheets/repo";

/**
 * Layanan Kas Warga (PRD eRTe Kas & Iuran v1.0 §5.1) — tab `kas`.
 *
 * Buku besar append-only. Transaksi TIDAK PERNAH diubah atau dihapus; salah
 * catat dikoreksi dengan entri balik (`storno_untuk` menunjuk baris aslinya).
 * Saldo dihitung, tidak disimpan — menyimpan saldo = sumber ketidakcocokan
 * dengan buku (§5.1).
 */

const TAB = "kas";

export const KAS_HEADERS = [
	"id_kas",
	"tanggal",
	"jenis",
	"kategori",
	"nominal",
	"keterangan",
	"ref_id_iuran",
	"storno_untuk",
	"is_storno",
	"dibuat_oleh",
	"dibuat_pada",
];

export class KasNotFoundError extends Error {}
export class KasSudahStornoError extends Error {}

export type RingkasanKas = {
	/** Total sepanjang masa, bukan bulan terpilih. */
	saldo: number;
	masuk: number;
	keluar: number;
};

export type DaftarKas = {
	rows: Row[];
	ringkasan: RingkasanKas;
};

/**
 * Bentuk filter + nama parameternya ada di `@/lib/schemas/kas` (dipakai route
 * DAN klien). Di sini hanya penegakan: saringan BACA, nol perubahan model data.
 */
const RE_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

function normalisasiTeks(v: string | undefined): string | undefined {
	const t = v?.trim();
	return t ? t : undefined;
}

/**
 * Nilai tak sah DIBUANG, bukan membuat request gagal: filter cuma menyaring
 * tampilan, dan pengurus yang mengetik tanggal ngawur tidak boleh melihat
 * layar galat alih-alih bukunya. Buku tetap utuh; daftarnya kembali tanpa
 * saringan itu.
 *
 * `bulan` ikut divalidasi bentuknya (YYYY-MM) — tanpa itu `?bulan=agustus`
 * jadi rentang "agustus-01".."agustus-31" yang tak pernah cocok dengan tanggal
 * ISO, dan pengurus melihat buku KOSONG padahal isinya ada. Kosong ≠ cocok.
 */
export function bersihkanFilter(f: FilterKas): FilterKas {
	const bulan = normalisasiTeks(f.bulan);
	const dari = normalisasiTeks(f.dari);
	const sampai = normalisasiTeks(f.sampai);
	const jenis = normalisasiTeks(f.jenis);
	const kategori = normalisasiTeks(f.kategori);
	return {
		bulan: bulan && /^\d{4}-\d{2}$/.test(bulan) ? bulan : undefined,
		dari: dari && RE_TANGGAL.test(dari) ? dari : undefined,
		sampai: sampai && RE_TANGGAL.test(sampai) ? sampai : undefined,
		jenis: JENIS_KAS.find((j) => j === jenis),
		kategori: KATEGORI_SAH.has(kategori ?? "") ? kategori : undefined,
	};
}

/** Rentang tanggal efektif; `bulan` = singkatan rentang sebulan penuh. */
function rentang(f: FilterKas): { dari?: string; sampai?: string } {
	const bulan = normalisasiTeks(f.bulan);
	if (!bulan) return { dari: f.dari, sampai: f.sampai };
	// Rentang eksplisit MENANG atas `bulan`: dua kontrol di UI yang sama, dan
	// hasil irisan keduanya gampang jadi daftar kosong yang membingungkan.
	if (f.dari || f.sampai) return { dari: f.dari, sampai: f.sampai };
	return { dari: `${bulan}-01`, sampai: `${bulan}-31` };
}

/**
 * Satu baris lolos saringan? Dipakai daftar DAN ringkasan supaya angka di
 * kartu selalu cocok dengan baris yang terlihat — dulu keduanya menghitung
 * syaratnya sendiri-sendiri, cara termudah membuat dua angka berbeda.
 *
 * Baris tanpa tanggal tetap lolos saat tak ada filter tanggal, tapi GUGUR saat
 * rentang dipasang: baris yang tak bisa ditanggalkan tak bisa diklaim masuk
 * rentang mana pun.
 */
function lolos(
	r: Row,
	f: FilterKas,
	range: { dari?: string; sampai?: string },
) {
	if (range.dari || range.sampai) {
		const t = r.tanggal || "";
		if (!t) return false;
		if (range.dari && t < range.dari) return false;
		if (range.sampai && t > range.sampai) return false;
	}
	if (f.jenis && r.jenis !== f.jenis) return false;
	// Kategori tak dikenal dihitung LAIN_LAIN — sama seperti label di kartu,
	// supaya "lain lain" tidak diam-diam menyembunyikan baris yang ada.
	if (f.kategori) {
		const k = r.kategori || "LAIN_LAIN";
		if (k !== f.kategori) return false;
	}
	return true;
}

/** Jenis sah per kategori; LAIN_LAIN ada di kedua jenis (lihat KATEGORI_KAS). */
const KATEGORI_SAH = new Set(
	Object.values(KATEGORI_KAS).flatMap((ks) => [...ks]),
);

function angka(v: string | undefined): number {
	const n = Number(v ?? 0);
	return Number.isFinite(n) ? n : 0;
}

/**
 * Baris yang sudah dikoreksi (ada entri balik menunjuk ke dirinya) ditandai
 * `_tercoret` untuk UI — coret visual, bukan dihapus dari buku (§4.1).
 */
function tandaiTercoret(rows: Row[]): Row[] {
	const dikoreksi = new Set(
		rows.map((r) => r.storno_untuk).filter((v): v is string => !!v),
	);
	return rows.map((r) =>
		dikoreksi.has(r.id_kas) ? { ...r, _tercoret: "TRUE" } : r,
	);
}

/**
 * Kolom yang boleh dilihat warga (PRD §6). Sisanya operasional/internal:
 * `dibuat_oleh` (siapa mencatat), `storno_untuk` + `ref_id_iuran` (jejak
 * koreksi & iuran), `id_rt`/`_nama_rt` (penanda agregat antar-RT).
 *
 * Daftar putih, bukan daftar hitam: kolom baru di tab `kas` TIDAK otomatis
 * bocor ke warga; harus ditambahkan ke sini dengan sadar.
 */
const KOLOM_PUBLIK = [
	"id_kas",
	"tanggal",
	"jenis",
	"kategori",
	"nominal",
	"keterangan",
	"is_storno",
	"_tercoret",
] as const;

/** Buang kolom operasional. Dipakai jalur warga saja, bukan jalur pengurus. */
export function untukPublik(rows: Row[]): Row[] {
	return pilihKolom(rows, KOLOM_PUBLIK);
}

/**
 * Ambil sebagian kolom saja. `dibuat_oleh`/`storno_untuk`/`ref_id_iuran`
 * dibuang di jalur yang memakainya (lihat `KOLOM_PUBLIK`) — yang melihat UANG
 * tak perlu jejak akun pencatat atau koreksi internal.
 */
function pilihKolom(rows: Row[], kolom: readonly string[]): Row[] {
	return rows.map((r) => {
		const out: Row = {};
		for (const k of kolom) {
			if (r[k] !== undefined) out[k] = r[k];
		}
		return out;
	});
}

/**
 * Buku kas RW SENDIRI (Udi 2026-09-28: "RW juga punya kas. bisa nambah keluar
 * yang tidak melibatkan RT").
 *
 * INI BUKAN `listKasRw` di bawah. Dua hal berbeda dengan sengaja dipisah:
 *
 *   `listKasRw`      = rekap GABUNGAN kas RT-nya (pengawasan lintas-RT, baca saja)
 *   `listKasRwSendiri` = buku MILIK RW (uang wilayah, RW yang mencatat sendiri)
 *
 * Namanya sengaja panjang dan berbeda; menggabungkan keduanya jadi satu fungsi
 * ber-flag akan membuat "melihat kas RT orang" dan "melihat kas sendiri" hanya
 * terpaut satu argumen boolean — cara termudah mencampur dua batas kewenangan.
 *
 * Barisnya disusun `susunKas` yang SAMA dengan kas RT: saldo, sortir, dan
 * penyaringan satu aturan. Menyalin aturan saldo adalah cara paling mudah
 * membuat dua halaman kas berbeda angka.
 */
export async function listKasRwSendiri(
	filter: FilterKas = {},
): Promise<DaftarKas> {
	const { listKasRwSendiri: baca } = await import("@/lib/sheets/kas-rw");
	return susunKas(await baca(), filter);
}

/**
 * Catat transaksi ke buku RW. Append-only, sama seperti kas RT.
 *
 * `oleh` diisi email pencatat supaya jejak audit buku RW menunjukkan pengurus
 * RW yang mencatat; nilainya TIDAK dibuang di jalur RW (berbeda dari
 * `untukPublik` yang menyembunyikannya dari warga) — RW mencatat bukunya
 * sendiri, jadi ia berhak tahu siapa yang mencatat.
 */
export async function catatKasRw(
	input: KasCreateInput,
	oleh: string,
	now = new Date(),
): Promise<Row> {
	const { catatKasRw: tulis } = await import("@/lib/sheets/kas-rw");
	const row: Row = {
		id_kas: ulid(),
		tanggal: input.tanggal,
		jenis: input.jenis,
		kategori: input.kategori,
		nominal: String(input.nominal),
		keterangan: input.keterangan,
		ref_id_iuran: "",
		storno_untuk: "",
		is_storno: "FALSE",
		dibuat_oleh: oleh,
		dibuat_pada: now.toISOString(),
	};
	await tulis(row);
	return row;
}

/**
 * Koreksi transaksi buku RW dengan entri balik — aturan sama dengan
 * `koreksiKas` kas RT: baris asli dibiarkan tercoret, entri balik mewarisi
 * kategori, dan koreksi kedua atas baris yang sama DITOLAK (idempoten).
 *
 * Ditulis terpisah dari `koreksiKas` karena lokasi bukunya berbeda; memakai
 * ulang `koreksiKas` akan mencoret baris di tab `kas` RT yang sedang aktif.
 */
export async function koreksiKasRw(
	id: string,
	keterangan: string | undefined,
	oleh: string,
	now = new Date(),
): Promise<{ asli: Row; balik: Row }> {
	const { listKasRwSendiri: baca, catatKasRw: tulis } = await import(
		"@/lib/sheets/kas-rw"
	);
	const semua = await baca();
	const asli = semua.find((r) => r.id_kas === id);
	if (!asli) throw new KasNotFoundError("Transaksi tidak ditemukan.");
	if (semua.some((r) => r.storno_untuk === id)) {
		throw new KasSudahStornoError("Transaksi ini sudah dikoreksi.");
	}

	const balik: Row = {
		id_kas: ulid(),
		tanggal: asli.tanggal,
		jenis: asli.jenis === "MASUK" ? JENIS_KAS[1] : JENIS_KAS[0],
		kategori: asli.kategori,
		nominal: asli.nominal,
		keterangan: keterangan?.trim()
			? keterangan.trim()
			: `Koreksi: ${asli.keterangan}`,
		ref_id_iuran: "",
		storno_untuk: asli.id_kas,
		is_storno: "TRUE",
		dibuat_oleh: oleh,
		dibuat_pada: now.toISOString(),
	};
	await tulis(balik);
	return { asli, balik };
}

export async function listKas(filter: FilterKas = {}): Promise<DaftarKas> {
	return susunKas(await getAllOpsional(TAB), filter);
}

/**
 * Susun daftar + ringkasan dari baris yang SUDAH dibaca. Dipisah dari `listKas`
 * supaya jalur RW (gabungan semua RT, tiap baris sudah ber-`_id_rt`) memakai
 * aturan sortir/filter/saldo yang sama — bukan salinannya. Salinan aturan
 * saldo adalah cara paling mudah membuat dua halaman kas tidak cocok angkanya.
 *
 * Saldo TIDAK pernah tersaring (§4.1 langkah 1): ia angka uang di tangan.
 * Masuk/keluar mengikuti saringan yang sama dengan daftar, supaya angka di
 * kartu selalu cocok dengan baris yang terlihat.
 */
export function susunKas(semua: Row[], filter: FilterKas = {}): DaftarKas {
	const f = bersihkanFilter(filter);
	const range = rentang(f);

	let saldo = 0;
	let masuk = 0;
	let keluar = 0;
	for (const r of semua) {
		const n = angka(r.nominal);
		if (lolos(r, f, range)) {
			if (r.jenis === "MASUK") masuk += n;
			else keluar += n;
		}
		saldo += r.jenis === "MASUK" ? n : -n;
	}

	const rows = tandaiTercoret(semua)
		.filter((r) => lolos(r, f, range))
		.sort((a, b) => {
			const t = (b.tanggal || "").localeCompare(a.tanggal || "");
			return t !== 0
				? t
				: (b.dibuat_pada || "").localeCompare(a.dibuat_pada || "");
		});

	return { rows, ringkasan: { saldo, masuk, keluar } };
}

/** Catat satu transaksi kas. Append-only — tidak ada jalur edit (§3). */
export async function catatKas(
	input: KasCreateInput,
	oleh: string,
	now = new Date(),
): Promise<Row> {
	await pastikanTab(TAB, KAS_HEADERS);
	const row: Row = {
		id_kas: ulid(),
		tanggal: input.tanggal,
		jenis: input.jenis,
		kategori: input.kategori,
		nominal: String(input.nominal),
		keterangan: input.keterangan,
		ref_id_iuran: "",
		storno_untuk: "",
		is_storno: "FALSE",
		dibuat_oleh: oleh,
		dibuat_pada: now.toISOString(),
	};
	await append(TAB, row);
	// `aggregateFlat` menyimpan hasilnya di cache in-process (60 s) supaya
	// /kas-rw tidak membaca ulang seluruh spreadsheet RT tiap muat. Tanpa
	// pembatalan di sini, transaksi yang baru dicatat tidak muncul sampai TTL
	// habis — keterlambatan yang sebelumnya tidak ada.
	invalidate(TAB);
	return row;
}

/**
 * Koreksi satu transaksi dengan entri balik (§4.1 langkah 4).
 *
 * Baris asli DIBIARKAN di buku dan ditandai tercoret; entri balik membawa jenis
 * terbalik + nominal sama, dan MEWARISI kategori baris asli supaya laporan per
 * kategori saling mengurangkan alih-alih menumpuk di LAIN_LAIN.
 *
 * Idempoten: koreksi kedua atas baris yang sama ditolak. Tanpa ini, klik dobel
 * menghasilkan dua entri balik dan saldo berubah dari seharusnya.
 */
export async function koreksiKas(
	id: string,
	keterangan: string | undefined,
	oleh: string,
	now = new Date(),
): Promise<{ asli: Row; balik: Row }> {
	await pastikanTab(TAB, KAS_HEADERS);
	const semua = await getAllOpsional(TAB);
	const asli = semua.find((r) => r.id_kas === id);
	if (!asli) throw new KasNotFoundError("Transaksi tidak ditemukan.");
	if (semua.some((r) => r.storno_untuk === id)) {
		throw new KasSudahStornoError("Transaksi ini sudah dikoreksi.");
	}

	const balik: Row = {
		id_kas: ulid(),
		tanggal: asli.tanggal,
		jenis: asli.jenis === "MASUK" ? JENIS_KAS[1] : JENIS_KAS[0],
		kategori: asli.kategori,
		nominal: asli.nominal,
		keterangan: keterangan?.trim()
			? keterangan.trim()
			: `Koreksi: ${asli.keterangan}`,
		ref_id_iuran: "",
		storno_untuk: asli.id_kas,
		is_storno: "TRUE",
		dibuat_oleh: oleh,
		dibuat_pada: now.toISOString(),
	};
	await append(TAB, balik);
	// Sama seperti `catatKas`: entri balik harus langsung terlihat di /kas-rw.
	invalidate(TAB);
	return { asli, balik };
}
