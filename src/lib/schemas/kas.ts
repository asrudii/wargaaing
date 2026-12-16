import { z } from "zod";

/**
 * Kas Warga (PRD eRTe Kas & Iuran v1.0 §5.1).
 *
 * Tab `kas` adalah BUKU BESAR RT dan append-only: transaksi tidak pernah
 * diubah/dihapus. Koreksi dilakukan dengan menulis entri balik (storno) yang
 * menunjuk `storno_untuk`, sehingga buku tetap bisa diaudit dan tak ada nilai
 * yang hilang diam-diam (§3).
 */

export const JENIS_KAS = ["MASUK", "KELUAR"] as const;
export type JenisKas = (typeof JENIS_KAS)[number];

/**
 * Kategori sah PER JENIS — memasukkan "KEGIATAN" sebagai pemasukan berarti
 * buku besar salah baca. Ditegakkan di schema, bukan di UI saja.
 */
export const KATEGORI_KAS: Record<JenisKas, readonly string[]> = {
	MASUK: ["IURAN", "DONASI", "LAIN_LAIN"],
	KELUAR: ["KEGIATAN", "OPERASIONAL", "SOSIAL", "LAIN_LAIN"],
};

export const MAKS_KETERANGAN = 200;

/**
 * Nama parameter filter daftar kas (permintaan Udi 2026-09-23). SATU daftar
 * untuk dua sisi: route membacanya dari query string, klien menulisnya. Kalau
 * keduanya menyusun namanya sendiri-sendiri, cepat atau lambat klien mengirim
 * `kategori` sementara route membaca `kat` — dan filternya diam-diam tak jalan.
 */
export const KAS_FILTER_PARAMS = [
	"bulan",
	"dari",
	"sampai",
	"jenis",
	"kategori",
] as const;

/**
 * Saringan BACA atas buku kas — tidak mengubah satu baris pun di tab `kas`.
 * `bulan` (YYYY-MM) singkatan rentang sebulan penuh; `dari`/`sampai`
 * (YYYY-MM-DD, inklusif) untuk rentang bebas seperti "kas 1–15" atau lintas
 * bulan. Kalau keduanya diisi, rentang menang (lihat `rentang` di service).
 */
export type FilterKas = Partial<
	Record<(typeof KAS_FILTER_PARAMS)[number], string>
>;

/**
 * Baca filter dari query string. Tiap route kas (pengurus, warga, RW) memakai
 * ini supaya bentuk saringan identik di ketiganya — dan `?rt=` TIDAK ikut,
 * karena RT bukan saringan: ia cakupan yang ditentukan server dari akun.
 */
export function bacaFilterKas(q: URLSearchParams): FilterKas {
	const f: FilterKas = {};
	for (const p of KAS_FILTER_PARAMS) {
		const v = q.get(p)?.trim();
		if (v) f[p] = v;
	}
	return f;
}

/**
 * Entri storno MEWARISI kategori baris aslinya meski jenisnya berlawanan
 * (KELUAR berkategori "IURAN" sah untuk pembatalan iuran). Baris itu dibuat
 * server di `services/kas.ts`, tidak lewat form — jadi aturan kategori-cocok-
 * jenis hanya berlaku untuk input pengurus, dan laporan per kategori bisa
 * mengurangkan ke kategori yang sama alih-alih menumpuknya di LAIN_LAIN.
 */
export function kategoriSahUntuk(jenis: string, kategori: string): boolean {
	return KATEGORI_KAS[jenis as JenisKas]?.includes(kategori) ?? false;
}

const tanggal = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus format YYYY-MM-DD");

/** Rupiah bulat > 0, disimpan tanpa titik (§5.1). */
const nominal = z
	.number()
	.int("Nominal harus bilangan bulat")
	.positive("Nominal harus lebih dari 0")
	.max(1_000_000_000, "Nominal terlalu besar");

export const kasCreateSchema = z
	.object({
		tanggal,
		jenis: z.enum(JENIS_KAS),
		kategori: z.string().min(1, "Kategori wajib dipilih"),
		nominal,
		keterangan: z
			.string()
			.trim()
			.min(1, "Keterangan wajib diisi")
			.max(MAKS_KETERANGAN, `Keterangan maksimal ${MAKS_KETERANGAN} karakter`),
	})
	.refine((v) => kategoriSahUntuk(v.jenis, v.kategori), {
		path: ["kategori"],
		message: "Kategori tidak sesuai dengan jenis transaksi",
	});

export type KasCreateInput = z.infer<typeof kasCreateSchema>;

/** POST /kas/:id/storno — keterangan pengganti opsional (§4.1 langkah 4). */
export const kasStornoSchema = z.object({
	keterangan: z
		.string()
		.trim()
		.max(MAKS_KETERANGAN, `Keterangan maksimal ${MAKS_KETERANGAN} karakter`)
		.optional(),
});

export type KasStornoInput = z.infer<typeof kasStornoSchema>;
