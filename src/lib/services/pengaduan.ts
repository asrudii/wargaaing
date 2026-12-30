import { ulid } from "ulid";
import {
	canTransitionAduan,
	normalizeHp,
	type PengaduanCreateInput,
	type PengaduanUpdateInput,
	STATUS_ADUAN,
} from "@/lib/schemas/pengaduan";
import {
	append,
	getAll,
	pastikanTab,
	type Row,
	updateBy,
} from "@/lib/sheets/repo";

/**
 * Layanan pengaduan (PRD §5). Tab `pengaduan`.
 *
 * Nomor tiket = identitas yang dipegang warga. Dibuat dari tanggal + 4 char
 * acak: pendek cukup untuk dibacakan lewat telepon, dan tidak bisa ditebak
 * berurutan (tiket berurutan = siapa pun bisa membaca aduan orang lain).
 */

const TAB = "pengaduan";

/**
 * Header tab `pengaduan`, cermin dari `scripts/init-pengaduan-tab.mjs`.
 * Tab ini dulu hanya lahir dari skrip bootstrap manual; RT yang ditambah
 * sesudahnya tidak punya tabnya, jadi aduan pertama warga gagal
 * `Sheet "pengaduan" has no header row`.
 */
const PENGADUAN_HEADERS = [
	"id_pengaduan",
	"nomor_tiket",
	"nama_pelapor",
	"no_hp_pelapor",
	"kategori",
	"urgensi",
	"lokasi",
	"isi_aduan",
	"status_aduan",
	"catatan_pengurus",
	"ditangani_oleh",
	"dibuat_pada",
	"diperbarui_pada",
	"diperbarui_oleh",
];

/** Thrown saat transisi status tidak sah. */
export class InvalidTransitionError extends Error {}
/** Thrown saat tiket tidak ditemukan. */
export class TicketNotFoundError extends Error {}

/** Alfabet tanpa 0/O/1/I/L — warga membacakan tiket lewat telepon. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomSuffix(len = 4): string {
	const bytes = new Uint8Array(len);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Format: ADU-YYMMDD-XXXX (mis. ADU-260830-K7M2). */
export function newTicket(now = new Date()): string {
	const yy = String(now.getFullYear()).slice(2);
	const mm = String(now.getMonth() + 1).padStart(2, "0");
	const dd = String(now.getDate()).padStart(2, "0");
	return `ADU-${yy}${mm}${dd}-${randomSuffix()}`;
}

/** Bentuk aduan yang boleh dilihat pengurus (semua kolom). */
export type Aduan = Row;

/**
 * Bentuk aman untuk warga: identitas pelapor TIDAK dikembalikan.
 * Siapa pun yang memegang tiket bisa cek status, jadi payload-nya minimal.
 */
export type AduanPublik = {
	nomor_tiket: string;
	kategori: string;
	lokasi: string;
	status_aduan: string;
	catatan_pengurus: string;
	dibuat_pada: string;
	diperbarui_pada: string;
};

function toPublik(r: Row): AduanPublik {
	return {
		nomor_tiket: r.nomor_tiket,
		kategori: r.kategori,
		lokasi: r.lokasi,
		status_aduan: r.status_aduan,
		// Catatan hanya relevan (dan hanya ada) saat selesai/ditolak.
		catatan_pengurus: r.catatan_pengurus || "",
		dibuat_pada: r.dibuat_pada,
		diperbarui_pada: r.diperbarui_pada || "",
	};
}

/**
 * Simpan aduan baru. Mengembalikan nomor tiket — satu-satunya cara warga
 * melacak aduannya, jadi UI wajib menampilkannya jelas.
 */
export async function createPengaduan(
	input: PengaduanCreateInput,
	now = new Date(),
): Promise<{ nomor_tiket: string }> {
	const nomor_tiket = newTicket(now);
	await pastikanTab(TAB, PENGADUAN_HEADERS);
	await append(TAB, {
		id_pengaduan: ulid(),
		nomor_tiket,
		nama_pelapor: input.nama_pelapor,
		no_hp_pelapor: normalizeHp(input.no_hp_pelapor),
		kategori: input.kategori,
		urgensi: input.urgensi,
		lokasi: input.lokasi,
		isi_aduan: input.isi_aduan,
		status_aduan: STATUS_ADUAN.BARU,
		catatan_pengurus: "",
		ditangani_oleh: "",
		dibuat_pada: now.toISOString(),
		diperbarui_pada: "",
		diperbarui_oleh: "",
	});
	return { nomor_tiket };
}

/** Cek status oleh warga. null = tiket tidak ada. Tanpa data pelapor. */
export async function cekPengaduan(
	nomorTiket: string,
): Promise<AduanPublik | null> {
	const rows = await getAll(TAB);
	const row = rows.find(
		(r) => r.nomor_tiket?.toUpperCase() === nomorTiket.trim().toUpperCase(),
	);
	return row ? toPublik(row) : null;
}

/** Semua aduan untuk pengurus, terbaru dulu. */
export async function listPengaduan(): Promise<Aduan[]> {
	const rows = await getAll(TAB);
	return rows.sort((a, b) =>
		(b.dibuat_pada || "").localeCompare(a.dibuat_pada || ""),
	);
}

/** Jumlah aduan yang belum ditangani — untuk lonceng di dashboard. */
export async function countAduanBaru(): Promise<number> {
	const rows = await getAll(TAB);
	return rows.filter((r) => r.status_aduan === STATUS_ADUAN.BARU).length;
}

/**
 * Pengurus mengubah status aduan. Transisi divalidasi di server, bukan hanya
 * disembunyikan di UI — aduan SELESAI/DITOLAK tidak bisa dibuka lagi.
 */
export async function updatePengaduan(
	idPengaduan: string,
	input: PengaduanUpdateInput,
	actor: string,
	now = new Date(),
): Promise<Aduan> {
	const rows = await getAll(TAB);
	const current = rows.find((r) => r.id_pengaduan === idPengaduan);
	if (!current) throw new TicketNotFoundError("Aduan tidak ditemukan");

	if (!canTransitionAduan(current.status_aduan, input.status_aduan)) {
		throw new InvalidTransitionError(
			`Tidak bisa mengubah status dari ${current.status_aduan} ke ${input.status_aduan}.`,
		);
	}

	return updateBy(TAB, "id_pengaduan", idPengaduan, {
		status_aduan: input.status_aduan,
		...(input.urgensi ? { urgensi: input.urgensi } : {}),
		catatan_pengurus: input.catatan_pengurus ?? "",
		ditangani_oleh: actor,
		diperbarui_pada: now.toISOString(),
		diperbarui_oleh: actor,
	});
}
