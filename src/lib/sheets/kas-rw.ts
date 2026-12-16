import { invalidate } from "@/lib/cache";
import {
	append,
	getAllOpsional,
	pastikanTab,
	type Row,
} from "@/lib/sheets/repo";
import { runWithRegistry } from "@/lib/tenant/registry";

/**
 * Buku Kas RW — tab `kas_rw` di spreadsheet INDUK (management), bukan di
 * spreadsheet RT mana pun.
 *
 * KENAPA LETAKNYA DI SINI (Udi 2026-09-28): "kas rw itu harus punya sendiri,
 * bukan gabungan kas dari RT. ganti jadi private untuk RW seperti per RT. jadi
 * RW juga punya kas. bisa nambah keluar yang tidak melibatkan RT."
 *
 * Sebelum ini `/kas-rw` adalah REKAP GABUNGAN: RW hanya bisa MEMBACA jumlah kas
 * semua RT-nya, dan route-nya bahkan menyatakan "tak akan pernah ada" operasi
 * tulis. Artinya RW tak punya uang sendiri di aplikasi — padahal RW menerima
 * iuran/kontribusi wilayah dan mengeluarkan biaya yang bukan urusan RT (rapat
 * RW, honor, alat bersama).
 *
 * KENAPA BUKAN SPREADSHEET RT: registry (`rt`) hanya mendaftar RT — tak ada
 * baris untuk RW, jadi RW tak punya spreadsheet yang bisa ditemukan lewat
 * `findTenant`. Modul yang datanya memang milik bersama karena itu hidup di
 * spreadsheet management, persis pola `users` dan `dokumen` — lihat
 * `references/tab-global-sheet-management.md` pada skill eRTe.
 *
 * `runWithRegistry` adalah kuncinya: ia mengunci spreadsheet management untuk
 * seluruh callback, sehingga `activeSpreadsheetId()` di dalam `repo` tidak lagi
 * mengikuti tenant aktif. Tanpa itu `rw` (yang tak punya `id_rt`) jatuh ke mode
 * agregat dan `activeSpreadsheetId()` MELEMPAR `AggregateModeError` — buku ini
 * mati justru bagi satu-satunya peran yang berhak memakainya.
 *
 * Model bukunya SAMA PERSIS dengan kas RT: append-only, tidak pernah diedit atau
 * dihapus, koreksi lewat entri balik. Saldo dihitung, tidak disimpan.
 */

const TAB = "kas_rw";

/**
 * Sama persis dengan `KAS_HEADERS` kas RT. Disengaja: aturan saldo, sortir, dan
 * penyaringan kas RT sudah teruji, dan buku RW memakai `susunKas` yang sama —
 * bukan salinannya. Dua daftar header yang berbeda berarti dua perilaku yang
 * berbeda.
 */
export const KAS_RW_HEADERS = [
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

/** Baca seluruh buku Kas RW. Tab boleh belum ada (RW belum pernah mencatat). */
export async function listKasRwSendiri(): Promise<Row[]> {
	return runWithRegistry(() => getAllOpsional(TAB));
}

/** Pastikan tab + header ada; buat kalau belum (idempotent). */
export async function pastikanTabKasRw(): Promise<void> {
	return runWithRegistry(() => pastikanTab(TAB, KAS_RW_HEADERS));
}

/**
 * Tambah satu baris ke buku RW. Append-only — tidak ada jalur edit.
 *
 * `pastikanTab` dipanggil di dalam blok yang sama supaya tabnya ada di
 * spreadsheet yang BENAR: dipanggil di luar `runWithRegistry`, ia akan dibuat di
 * spreadsheet RT yang sedang aktif dan `append` menyusul ke tempat lain.
 *
 * `invalidate(TAB)` WAJIB — tanpa itu baris yang baru dicatat tidak muncul sampai
 * TTL cache (60 s) habis, keterlambatan yang tidak ada di kas RT.
 */
export async function catatKasRw(record: Row): Promise<void> {
	await runWithRegistry(async () => {
		await pastikanTab(TAB, KAS_RW_HEADERS);
		await append(TAB, record);
		invalidate(TAB);
	});
}
