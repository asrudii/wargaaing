import { ulid } from "ulid";
import { rtConfig } from "@/lib/config";
import {
	canTransitionSurat,
	STATUS_SURAT,
	type SuratCreateInput,
	type SuratDecisionInput,
} from "@/lib/schemas/surat";
import { STATUS } from "@/lib/services/status";
import {
	formatNomorSurat,
	newKodeVerifikasi,
	newTiketSurat,
	samarkanNama,
	sudahKedaluwarsa,
	tanggalBerlaku,
} from "@/lib/services/surat-nomor";
import {
	appendReturningRow,
	findBy,
	getAll,
	pastikanTab,
	type Row,
	updateBy,
} from "@/lib/sheets/repo";
import { ALL_SLUG } from "@/lib/tenant/active";
import { currentTenantOrNull } from "@/lib/tenant/context";

/** Tab penyimpanan permohonan surat. */
const TAB = "surat";

/**
 * Header `surat` + ledger `nomor_surat`, cermin dari
 * `scripts/init-surat-tab.mjs`. Dulu keduanya hanya lahir dari skrip bootstrap
 * manual; RT yang ditambah sesudahnya tidak punya tabnya, jadi permohonan
 * pertama di RT itu gagal `Sheet "surat" has no header row`.
 */
const SURAT_HEADERS = [
	"id_surat",
	"nomor_tiket",
	"jenis_surat",
	"status_surat",
	"nomor_surat",
	"kode_verifikasi",
	"id_keluarga",
	"no_kk",
	"nama_pemohon",
	"nik_pemohon",
	"tempat_lahir",
	"tanggal_lahir",
	"jenis_kelamin",
	"agama",
	"pekerjaan",
	"status_perkawinan",
	"kewarganegaraan",
	"alamat",
	"blok_gang",
	"rt",
	"rw",
	"kelurahan_desa",
	"kecamatan",
	"keperluan",
	"no_hp",
	"catatan_pengurus",
	"disetujui_oleh",
	"tanggal_terbit",
	"dibuat_pada",
	"diperbarui_pada",
	"email_pemohon",
];

/** Ledger alokasi nomor: satu baris = satu nomor terpakai (PRD §4.4). */
const NOMOR_SURAT_HEADERS = ["id_surat", "dialokasikan_pada"];

export class WargaTidakDitemukanError extends Error {}
export class SuratNotFoundError extends Error {}
export class InvalidSuratTransitionError extends Error {}

/** Identitas hasil pencocokan No. KK + NIK (§4.3). Tidak diisi warga. */
export type IdentitasPemohon = {
	id_keluarga: string;
	no_kk: string;
	nama: string;
	nik: string;
	alamat: string;
	blok_gang: string;
	rt: string;
	rw: string;
	kelurahan_desa: string;
	kecamatan: string;
	tempat_lahir: string;
	tanggal_lahir: string;
	jenis_kelamin: string;
	agama: string;
	pekerjaan: string;
	status_perkawinan: string;
	kewarganegaraan: string;
};

/**
 * Ambil identitas pemohon dari AKUN yang sudah disetujui Ketua RT.
 *
 * `idKeluarga` + `nik` datang dari baris `users` — ditulis server saat approval
 * registrasi, tidak pernah dari input permohonan. Jadi warga tidak bisa
 * mengajukan surat atas nama keluarga lain walau tahu No. KK-nya.
 */
export async function identitasDariAkun(
	idKeluarga: string,
	nik: string,
): Promise<IdentitasPemohon> {
	const kk = await findBy("keluarga", "id_keluarga", idKeluarga);
	if (!kk || kk.is_aktif === "FALSE") {
		throw new WargaTidakDitemukanError(
			"Data keluarga yang terhubung ke akunmu tidak ditemukan. Hubungi pengurus RT.",
		);
	}
	if (kk.status_verifikasi !== STATUS.TERVERIFIKASI) {
		throw new WargaTidakDitemukanError(
			"Data KK-mu belum diverifikasi pengurus, jadi surat belum bisa diajukan.",
		);
	}

	const anggota = (await getAll("warga")).find(
		(w) =>
			w.nik === nik && w.id_keluarga === idKeluarga && w.is_aktif !== "FALSE",
	);
	if (!anggota) {
		throw new WargaTidakDitemukanError(
			"Data dirimu tidak ada lagi di KK tersebut. Hubungi pengurus RT.",
		);
	}

	return bentukIdentitas(kk, anggota);
}

/** Susun snapshot identitas dari baris keluarga + warga. */
function bentukIdentitas(
	kk: Record<string, string>,
	anggota: Record<string, string>,
): IdentitasPemohon {
	return {
		id_keluarga: kk.id_keluarga,
		no_kk: kk.no_kk,
		nama: anggota.nama_lengkap,
		nik: anggota.nik,
		alamat: kk.alamat,
		blok_gang: kk.blok_gang ?? "",
		rt: kk.rt || rtConfig.rt,
		rw: kk.rw || rtConfig.rw,
		kelurahan_desa: kk.kelurahan_desa || rtConfig.kelurahan_desa,
		kecamatan: kk.kecamatan || rtConfig.kecamatan,
		tempat_lahir: anggota.tempat_lahir ?? "",
		tanggal_lahir: anggota.tanggal_lahir ?? "",
		jenis_kelamin: anggota.jenis_kelamin ?? "",
		agama: anggota.agama ?? "",
		pekerjaan: anggota.pekerjaan ?? "",
		status_perkawinan: anggota.status_perkawinan ?? "",
		kewarganegaraan: anggota.kewarganegaraan || "WNI",
	};
}

/**
 * Ajukan permohonan surat. Identitas disalin dari hasil pencocokan (snapshot),
 * bukan referensi: surat yang sudah terbit harus tetap memuat data seperti saat
 * diterbitkan, walau data warga berubah setelahnya.
 */
export async function ajukanSurat(
	input: SuratCreateInput,
	akun: { email: string; idKeluarga: string; nik: string },
	now = new Date(),
): Promise<{ nomor_tiket: string }> {
	const p = await identitasDariAkun(akun.idKeluarga, akun.nik);
	const nomor_tiket = newTiketSurat();

	await pastikanTab(TAB, SURAT_HEADERS);
	await appendReturningRow(TAB, {
		id_surat: ulid(),
		nomor_tiket,
		jenis_surat: input.jenis_surat,
		status_surat: STATUS_SURAT.MENUNGGU,
		nomor_surat: "",
		kode_verifikasi: "",
		email_pemohon: akun.email.toLowerCase(),
		id_keluarga: p.id_keluarga,
		no_kk: p.no_kk,
		nama_pemohon: p.nama,
		nik_pemohon: p.nik,
		tempat_lahir: p.tempat_lahir,
		tanggal_lahir: p.tanggal_lahir,
		jenis_kelamin: p.jenis_kelamin,
		agama: p.agama,
		pekerjaan: p.pekerjaan,
		status_perkawinan: p.status_perkawinan,
		kewarganegaraan: p.kewarganegaraan,
		alamat: p.alamat,
		blok_gang: p.blok_gang,
		rt: p.rt,
		rw: p.rw,
		kelurahan_desa: p.kelurahan_desa,
		kecamatan: p.kecamatan,
		keperluan: input.keperluan,
		no_hp: input.no_hp,
		catatan_pengurus: "",
		disetujui_oleh: "",
		tanggal_terbit: "",
		dibuat_pada: now.toISOString(),
		diperbarui_pada: "",
	});

	return { nomor_tiket };
}

/** Tab ledger alokasi nomor surat. Satu baris = satu nomor terpakai. */
const TAB_NOMOR = "nomor_surat";

/**
 * Alokasikan nomor urut surat tanpa lock (PRD §4.4).
 *
 * Caranya: append satu baris ke ledger `nomor_surat` dan pakai nomor baris yang
 * DIKEMBALIKAN SERVER sebagai nomor urut. Dua pengurus yang menyetujui pada
 * detik yang sama mendapat dua baris berbeda, jadi dua nomor berbeda —
 * mustahil tabrakan tanpa transaksi.
 *
 * ponytail: nomor urut = nomor baris ledger, jadi tidak reset per tahun.
 * add when: RT minta penomoran ulang tiap Januari → simpan tahun di ledger dan
 * hitung offset baris pertama tahun itu.
 */
async function alokasiNomorUrut(idSurat: string, now: Date): Promise<number> {
	await pastikanTab(TAB_NOMOR, NOMOR_SURAT_HEADERS);
	const row = await appendReturningRow(TAB_NOMOR, {
		id_surat: idSurat,
		dialokasikan_pada: now.toISOString(),
	});
	// baris 1 = header, jadi baris 2 = nomor 1.
	return row - 1;
}

/** Bentuk aman untuk warga pemegang tiket: tanpa NIK & no HP. */
export type SuratPublik = {
	nomor_tiket: string;
	jenis_surat: string;
	status_surat: string;
	nomor_surat: string;
	kode_verifikasi: string;
	nama_pemohon: string;
	keperluan: string;
	catatan_pengurus: string;
	dibuat_pada: string;
	tanggal_terbit: string;
};

function toPublik(r: Row): SuratPublik {
	return {
		nomor_tiket: r.nomor_tiket,
		jenis_surat: r.jenis_surat,
		status_surat: r.status_surat,
		nomor_surat: r.nomor_surat || "",
		kode_verifikasi: r.kode_verifikasi || "",
		nama_pemohon: r.nama_pemohon,
		keperluan: r.keperluan,
		catatan_pengurus: r.catatan_pengurus || "",
		dibuat_pada: r.dibuat_pada,
		tanggal_terbit: r.tanggal_terbit || "",
	};
}

async function cariSurat(tiket: string) {
	const nomor = tiket.trim().toUpperCase();
	if (!nomor) return undefined;
	return (await getAll(TAB)).find(
		(row) => row.nomor_tiket?.toUpperCase() === nomor,
	);
}

function milikPemohon(row: Row, email: string): boolean {
	return (
		email.trim() !== "" &&
		row.email_pemohon?.toLowerCase() === email.toLowerCase()
	);
}

function terbaruDulu(a: Row, b: Row): number {
	return (b.dibuat_pada ?? "").localeCompare(a.dibuat_pada ?? "");
}

/** Cek status permohonan oleh warga (pakai nomor tiket). */
export async function cekSurat(tiket: string): Promise<SuratPublik | null> {
	const row = await cariSurat(tiket);
	return row ? toPublik(row) : null;
}

/**
 * Surat milik satu akun, terbaru dulu. Dipakai halaman "Surat Saya".
 * Difilter per email — warga tidak pernah melihat permohonan orang lain.
 */
export async function listSuratMilik(email: string): Promise<SuratPublik[]> {
	const rows = await getAll(TAB);
	return rows
		.filter((row) => milikPemohon(row, email))
		.sort(terbaruDulu)
		.map(toPublik);
}

/**
 * Baris lengkap untuk HALAMAN CETAK — hanya untuk pemilik surat.
 *
 * Kepemilikan diperiksa lewat email sesi, bukan lewat nomor tiket. Tiket dulu
 * jadi kredensial karena alur terbuka; sekarang alurnya di balik login, jadi
 * tiket yang bocor pun tidak membuka surat orang lain.
 */
export async function getSuratUntukCetak(
	tiket: string,
	emailPemilik: string,
): Promise<Row | null> {
	const row = await cariSurat(tiket);
	if (!row || row.status_surat !== STATUS_SURAT.DISETUJUI) return null;
	return milikPemohon(row, emailPemilik) ? row : null;
}

/** Antrean surat untuk pengurus, terbaru dulu. */
export async function listSurat(): Promise<Row[]> {
	const rows = await getAll(TAB);
	return [...rows].sort(terbaruDulu);
}

/** Jumlah permohonan menunggu — untuk lonceng dashboard. */
export async function countSuratMenunggu(): Promise<number> {
	const rows = await getAll(TAB);
	return rows.filter((r) => r.status_surat === STATUS_SURAT.MENUNGGU).length;
}

/**
 * Keputusan pengurus atas permohonan (§4.3). Saat DISETUJUI: nomor surat
 * dialokasikan LEWAT LEDGER (server yang menentukan), kode verifikasi dibuat,
 * dan tanggal terbit dicatat. Sebelum itu surat tidak punya nomor sama sekali —
 * nomor hanya lahir dari persetujuan, bukan dari pengajuan.
 */
export async function putuskanSurat(
	id: string,
	input: SuratDecisionInput,
	actorEmail: string,
	now = new Date(),
): Promise<Row> {
	const row = await findBy(TAB, "id_surat", id);
	if (!row) throw new SuratNotFoundError(`Surat ${id} tidak ditemukan`);

	if (!canTransitionSurat(row.status_surat, input.status_surat)) {
		throw new InvalidSuratTransitionError(
			`Tidak bisa mengubah surat dari ${row.status_surat} ke ${input.status_surat}`,
		);
	}

	const patch: Row = {
		status_surat: input.status_surat,
		catatan_pengurus: input.catatan_pengurus ?? "",
		diperbarui_pada: now.toISOString(),
	};

	if (input.status_surat === STATUS_SURAT.DISETUJUI) {
		const urut = await alokasiNomorUrut(id, now);
		// Nomor surat memakai RT TENANT yang menerbitkan, bukan kolom `rt` di
		// baris KK/surat: kolom itu data yang bisa salah isi (13 Sep: 10 dari 12
		// KK di sheet RT 01 berkolom rt="02" → surat RT 01 terbit bernomor RT 02).
		// Tenant aggregate tak punya RT tunggal, jadi barulah pakai nilai baris.
		const tenant = currentTenantOrNull();
		const rtTerbit = tenant && tenant.idRt !== ALL_SLUG ? tenant.idRt : row.rt;
		const rwTerbit = tenant && tenant.idRt !== ALL_SLUG ? tenant.rw : row.rw;
		patch.nomor_surat = formatNomorSurat(urut, rtTerbit, rwTerbit, now);
		patch.kode_verifikasi = newKodeVerifikasi();
		patch.tanggal_terbit = now.toISOString();
		patch.disetujui_oleh = actorEmail;
	}

	await updateBy(TAB, "id_surat", id, patch);
	return { ...row, ...patch };
}

/** Hasil verifikasi publik lewat QR (§4.5). Sengaja minim. */
export type HasilVerifikasi = {
	ditemukan: boolean;
	jenis_surat?: string;
	nomor_surat?: string;
	nama_disamarkan?: string;
	tanggal_terbit?: string;
	berlaku_sampai?: string;
	status?: "BERLAKU" | "KEDALUWARSA" | "DIBATALKAN";
};

/**
 * Verifikasi keaslian surat lewat kode 8 karakter. Halaman ini PUBLIK — siapa
 * pun yang memindai QR bisa membukanya, jadi jangan pernah kembalikan NIK,
 * alamat, no HP, atau keperluan (UU 27/2022).
 */
export async function verifikasiSurat(kode: string): Promise<HasilVerifikasi> {
	const k = kode.trim().toUpperCase();
	if (k.length !== 8) return { ditemukan: false };

	const rows = await getAll(TAB);
	const row = rows.find((r) => (r.kode_verifikasi || "").toUpperCase() === k);
	if (!row) return { ditemukan: false };

	const terbit = row.tanggal_terbit || "";
	const status: HasilVerifikasi["status"] =
		row.status_surat === STATUS_SURAT.DIBATALKAN
			? "DIBATALKAN"
			: sudahKedaluwarsa(terbit, now())
				? "KEDALUWARSA"
				: "BERLAKU";

	return {
		ditemukan: true,
		jenis_surat: row.jenis_surat,
		nomor_surat: row.nomor_surat,
		nama_disamarkan: samarkanNama(row.nama_pemohon),
		tanggal_terbit: terbit,
		berlaku_sampai: terbit
			? tanggalBerlaku(new Date(terbit)).toISOString()
			: "",
		status,
	};
}

function now(): Date {
	return new Date();
}
