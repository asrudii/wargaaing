import { ulid } from "ulid";
import {
	bolehUbahStatusKontribusi,
	type DonasiCreateInput,
	type DonasiUpdateInput,
	KODE_UNIK_MAKS,
	KODE_UNIK_MIN,
	type KontribusiAksi,
	type KontribusiCreateInput,
	pakaiKodeUnik,
} from "@/lib/schemas/donasi";
import {
	append,
	ConflictError,
	getAllOpsional,
	pastikanKolom,
	pastikanTab,
	type Row,
	updateBy,
} from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";

/**
 * Operasi tulis Donasi Per Event.
 *
 * Dipisah dari donasi.ts (baca/hitung) supaya berkasnya tetap enak dibaca dan
 * supaya invarian uang terkumpul di satu tempat.
 *
 * Uang donasi TERPISAH dari buku kas (keputusan Udi 2026-09-14, §9.3): tidak ada
 * baris yang pernah ditulis ke tab `kas`, jadi tidak ada dobel-catat.
 */

import {
	DONASI_HEADERS,
	DonasiKonflikError,
	DonasiNotFoundError,
	KONTRIBUSI_HEADERS,
	KontribusiNotFoundError,
	KontribusiStatusError,
	KontribusiSudahStornoError,
	KontribusiVerifikatorSendiriError,
	kodeUnikTerpakai,
	periksaBolehTerimaDonasi,
	TAB_DONASI,
	TAB_KONTRIBUSI,
	tandaiTercoret,
} from "@/lib/services/donasi";

export type { DonasiDenganProgres } from "@/lib/services/donasi";
/**
 * Nama yang dibutuhkan pemanggil tapi tinggal di donasi.ts (baca/hitung).
 * Diteruskan di sini supaya route cukup mengimpor satu berkas.
 */
export {
	DONASI_HEADERS,
	DonasiDitutupError,
	DonasiKonflikError,
	DonasiNotFoundError,
	getDonasi,
	getDonasiLintasRt,
	hariIni,
	hitungTerkumpul,
	KONTRIBUSI_HEADERS,
	KontribusiNotFoundError,
	KontribusiStatusError,
	KontribusiSudahStornoError,
	KontribusiVerifikatorSendiriError,
	listDonasi,
	listDonasiLintasRt,
	periksaBolehTerimaDonasi,
	TAB_DONASI,
	TAB_KONTRIBUSI,
} from "@/lib/services/donasi";

/** Buat kegiatan donasi baru. Hanya pengurus (dijaga route). */
export async function buatDonasi(
	input: DonasiCreateInput,
	idRt: string,
	oleh: string,
	now = new Date(),
): Promise<Row> {
	await pastikanKolomDonasi();
	const iso = now.toISOString();
	const row: Row = {
		id_donasi: ulid(),
		id_rt: idRt,
		judul: input.judul,
		deskripsi: input.deskripsi ?? "",
		target: String(input.target),
		tenggat: input.tenggat ?? "",
		bank_tujuan: input.bank_tujuan,
		nomor_tujuan: input.nomor_tujuan,
		kontak_penanggung_jawab: input.kontak_penanggung_jawab ?? "",
		status: "DIBUKA",
		dibuat_oleh: oleh,
		dibuat_pada: iso,
		diperbarui_pada: iso,
	};
	await append(TAB_DONASI, row);
	return row;
}

/**
 * Ubah kegiatan. `expectVersion` = `diperbarui_pada` yang dilihat klien; kalau
 * baris sudah berubah, tulis ditolak (optimistic lock, pola yang sama dengan
 * tab lain). Target boleh diturunkan walau sudah lewat — itu keputusan
 * pengurus, bukan sesuatu yang aplikasi boleh tolak.
 */
export async function ubahDonasi(
	id: string,
	patch: DonasiUpdateInput,
	idRt: string,
	now = new Date(),
): Promise<Row> {
	await pastikanKolomDonasi();
	const semua = await getAllOpsional(TAB_DONASI);
	const row = semua.find((r) => r.id_donasi === id);
	if (!row || row.id_rt !== idRt)
		throw new DonasiNotFoundError("Donasi tidak ditemukan.");

	const { diperbarui_pada, ...nilai } = patch;
	// Nilai dari body JSON bisa number; baris sheet selalu string. Konversi di sini
	// supaya `target` tersimpan sebagai "500000", bukan 500000.
	const isi: Row = { diperbarui_pada: now.toISOString() };
	for (const [k, v] of Object.entries(nilai)) {
		if (v === undefined) continue;
		isi[k] = typeof v === "number" ? String(v) : (v as string);
	}

	try {
		return await updateBy(TAB_DONASI, "id_donasi", id, isi, diperbarui_pada);
	} catch (e) {
		// ConflictError dari repo → error domain, supaya route tak perlu tahu soal
		// detail repo. Dicek dengan `instanceof`, BUKAN `e.name`: subclass Error
		// tidak otomatis menyetel `name`, jadi `e.name` tetap "Error" dan konflik
		// versi akan lolos jadi 500 alih-alih 409.
		if (e instanceof ConflictError) {
			throw new DonasiKonflikError(e.message);
		}
		throw e;
	}
}

/**
 * Buka/tutup donasi. Menutup TIDAK menghapus apa pun dan tidak mengunci
 * kontribusi yang masih MENUNGGU — verifikasi tetap boleh diselesaikan setelah
 * ditutup, karena uang yang sudah masuk harus bisa dicatat.
 */
export async function ubahStatusDonasi(
	id: string,
	status: "DIBUKA" | "DITUTUP",
	idRt: string,
	now = new Date(),
): Promise<Row> {
	await pastikanKolomDonasi();
	const semua = await getAllOpsional(TAB_DONASI);
	const row = semua.find((r) => r.id_donasi === id);
	if (!row || row.id_rt !== idRt)
		throw new DonasiNotFoundError("Donasi tidak ditemukan.");
	return updateBy(TAB_DONASI, "id_donasi", id, {
		status,
		diperbarui_pada: now.toISOString(),
	});
}

/**
 * Pastikan tab `donasi` ada DAN punya kolom terbaru.
 *
 * `pastikanTab` hanya menangani tab yang belum ada sama sekali — tab yang sudah
 * hidup TIDAK pernah dapat kolom baru, dan `append` membuang kunci tanpa kolom
 * TANPA error (`headers.map(h => record[h] ?? "")`). Jadi `bank_tujuan` dan
 * `nomor_tujuan` hilang senyap di setiap RT yang tab `donasi`-nya dibuat SEBELUM
 * kolom itu ada — persis kasus RT 01 staging (25 Sep 2026): pengurus mengisi
 * rekening di form, tersimpan "sukses" dengan `diperbarui_pada` baru, tapi
 * nilainya kosong di sheet, dan modal warga tetap menampilkan "Pengurus belum
 * mencantumkan tujuan transfer".
 *
 * Kelas bug yang sama sudah dua kali terjadi (`users`, `donasi_kontribusi`) dan
 * selalu karena `pastikanTab` disangka cukup. Karena itu fungsinya dipasangkan
 * di SATU tempat, bukan dipanggil berdampingan di tiap jalur tulis — supaya
 * jalur tulis baru tidak bisa lupa lagi.
 */
async function pastikanKolomDonasi(): Promise<void> {
	await pastikanTab(TAB_DONASI, DONASI_HEADERS);
	await pastikanKolom(TAB_DONASI, DONASI_HEADERS);
}

/**
 * Pastikan tab `donasi_kontribusi` ada DAN punya kolom terbaru.
 *
 * `pastikanTab` hanya menangani tab yang belum ada sama sekali — tab yang sudah
 * hidup (donasi yang sudah jalan) TIDAK pernah dapat kolom baru, dan `append`
 * membuang kunci tanpa kolom TANPA error. Jadi `metode_pembayaran` akan hilang
 * senyap di setiap RT yang sudah memakai fitur ini. Kelas bug yang sama sudah
 * pernah terjadi di tab `users` (lihat `pastikanKolomUsers`).
 */
async function pastikanKolomKontribusi(): Promise<void> {
	await pastikanTab(TAB_KONTRIBUSI, KONTRIBUSI_HEADERS);
	await pastikanKolom(TAB_KONTRIBUSI, KONTRIBUSI_HEADERS);
}

/**
 * Pilih kode unik 3 digit untuk satu klaim baru, menghindari tabrakan dengan
 * klaim MENUNGGU lain di kegiatan yang SAMA.
 *
 * Kenapa per kegiatan, bukan per RT: yang dicocokkan pengurus adalah mutasi
 * untuk satu kegiatan, dan nominal persis yang sama di dua kegiatan berbeda
 * tidak pernah membingungkan — kegiatan yang membedakan.
 *
 * Kenapa acak, bukan "kode bebas terkecil": pengambilan bebas-terkecil GAGAL
 * justru di kasus yang diminta dihindari. Dua klaim yang berjalan bersamaan
 * membaca daftar terpakai yang sama, lalu memilih kode bebas terkecil yang
 * sama — tabrakan hampir pasti. Dengan acak, tabrakan hanya terjadi kalau dua
 * permintaan bersamaan kebetulan menarik angka yang sama: 1 dari 900.
 *
 * SISA RISIKO (jujur, bukan nol): Sheets tidak punya transaksi, jadi dua klaim
 * yang benar-benar bersamaan masih bisa mendapat kode sama (peluang 1/900 per
 * pasangan). Akibatnya bukan data hilang — pengurus melihat dua klaim MENUNGGU
 * bernominal transfer identik di satu kegiatan, dan membedakannya dari nama /
 * waktu. Itu tebakan yang sama seperti sebelum kode unik ada, hanya jarang.
 *
 * ponytail: ruang 900 kode (100–999) dan tanpa lock. Kalau RT benar-benar
 * menembusnya (atau ada laporan dua nominal identik), naikkan ke ledger
 * `donasi_kode_unik` + `appendReturningRow` — pola yang sudah dipakai nomor
 * surat (services/surat.ts, PRD §4.4): nomor baris ditentukan SERVER, jadi
 * mustahil kembar tanpa lock. Biayanya satu tab + satu baca/tulis per klaim,
 * dan itu belum sepadan untuk penanda yang dicocokkan manual.
 */
export function pilihKodeUnik(
	terpakai: Set<number>,
	acak: () => number = Math.random,
): number {
	const bebas: number[] = [];
	for (let k = KODE_UNIK_MIN; k <= KODE_UNIK_MAKS; k += 1) {
		if (!terpakai.has(k)) bebas.push(k);
	}
	// Habis: pakai ulang apa pun yang ada, jangan sampai donasi warga ditolak
	// hanya karena kehabisan kode. Urutan acak supaya tidak selalu kode yang sama.
	const pilih = bebas.length > 0 ? bebas : rentangKode();
	return pilih[Math.floor(acak() * pilih.length)] ?? KODE_UNIK_MIN;
}

function rentangKode(): number[] {
	const semua: number[] = [];
	for (let k = KODE_UNIK_MIN; k <= KODE_UNIK_MAKS; k += 1) semua.push(k);
	return semua;
}

/**
 * Warga menyatakan donasinya. Selalu mulai dari status MENUNGGU — nominal tidak
 * dipercaya sampai pengurus memverifikasi mutasi rekening (§6.4).
 *
 * `tampilkan_nama=false` menyembunyikan nama di UI, TAPI `dibuat_oleh` tetap
 * email: anonim berarti tidak ditampilkan, bukan tidak tercatat (§6.6).
 */
export async function catatKontribusi(
	idDonasi: string,
	input: KontribusiCreateInput,
	pemberi: string,
	now = new Date(),
): Promise<Row> {
	await pastikanKolomDonasi();
	await pastikanKolomKontribusi();

	const donasi = (await getAllOpsional(TAB_DONASI)).find(
		(r) => r.id_donasi === idDonasi,
	);
	if (!donasi) throw new DonasiNotFoundError("Donasi tidak ditemukan.");
	// Donasi yang sudah ditutup / lewat tenggat tidak boleh terima donasi baru (§6.3).
	periksaBolehTerimaDonasi(donasi);

	// Kode unik hanya untuk uang yang masuk lewat MUTASI. Uang tunai diserahkan
	// langsung ke pengurus — tak ada mutasi untuk dicocokkan, dan menagih
	// "Rp50.023" tunai cuma membingungkan.
	const semua = await getAllOpsional(TAB_KONTRIBUSI);
	const kode = pakaiKodeUnik(input.metode_pembayaran)
		? pilihKodeUnik(
				kodeUnikTerpakai(semua.filter((k) => k.id_donasi === idDonasi)),
			)
		: 0;

	const row: Row = {
		id_kontribusi: ulid(),
		id_donasi: idDonasi,
		id_rt: donasi.id_rt,
		tanggal: input.tanggal,
		nominal: String(input.nominal),
		kode_unik: kode > 0 ? String(kode) : "",
		nominal_transfer: kode > 0 ? String(input.nominal + kode) : "",
		metode_pembayaran: input.metode_pembayaran,
		nama_pemberi: input.nama_pemberi ?? "",
		tampilkan_nama: input.tampilkan_nama ? "TRUE" : "FALSE",
		catatan_pemberi: input.catatan_pemberi ?? "",
		status: "MENUNGGU",
		catatan_pengurus: "",
		diverifikasi_oleh: "",
		diverifikasi_pada: "",
		bukti_pembayaran: "",
		storno_untuk: "",
		is_storno: "FALSE",
		dibuat_oleh: pemberi,
		dibuat_pada: now.toISOString(),
	};
	await append(TAB_KONTRIBUSI, row);
	return row;
}

/**
 * Pengurus memverifikasi / menolak / mengoreksi satu kontribusi.
 *
 * Dua pengaman yang sengaja di sini, bukan di UI:
 *  1. Pengurus DILARANG memverifikasi kontribusinya sendiri. Tanpa ini satu
 *     orang bisa membuka donasi, menyetor, lalu memverifikasi sendiri tanpa ada
 *     yang memeriksa (§6.5).
 *  2. Hanya baris MENUNGGU yang boleh pindah status. Salah verifikasi dikoreksi
 *     dengan storno, bukan dengan mengubah status baris lama.
 */
export async function aksiKontribusi(
	id: string,
	aksi: KontribusiAksi,
	oleh: string,
	now = new Date(),
): Promise<Row> {
	await pastikanKolomKontribusi();
	const semua = await getAllOpsional(TAB_KONTRIBUSI);
	const row = semua.find((r) => r.id_kontribusi === id);
	if (!row) throw new KontribusiNotFoundError("Kontribusi tidak ditemukan.");

	if (aksi.aksi === "storno") {
		if (row.status !== "DIVERIFIKASI") {
			throw new KontribusiStatusError(
				"Hanya donasi terverifikasi yang bisa dikoreksi.",
			);
		}
		if (semua.some((r) => r.storno_untuk === id)) {
			throw new KontribusiSudahStornoError("Donasi ini sudah dikoreksi.");
		}
		const balik: Row = {
			id_kontribusi: ulid(),
			id_donasi: row.id_donasi,
			id_rt: row.id_rt,
			tanggal: row.tanggal,
			nominal: row.nominal,
			// Entri balik mewarisi kode unik + nominal transfer aslinya, supaya
			// baris koreksi bisa ditelusuri ke mutasi yang sama.
			kode_unik: row.kode_unik ?? "",
			nominal_transfer: row.nominal_transfer ?? "",
			// Entri balik mewarisi metode aslinya supaya laporan audit tidak
			// kehilangan keterangan cara uang itu masuk.
			metode_pembayaran: row.metode_pembayaran ?? "",
			nama_pemberi: row.nama_pemberi,
			tampilkan_nama: row.tampilkan_nama,
			catatan_pemberi: aksi.catatan_pengurus?.trim()
				? aksi.catatan_pengurus.trim()
				: `Koreksi: ${row.nama_pemberi || "donasi"}`,
			status: "DIVERIFIKASI",
			catatan_pengurus: aksi.catatan_pengurus?.trim() ?? "",
			diverifikasi_oleh: oleh,
			diverifikasi_pada: now.toISOString(),
			bukti_pembayaran: "",
			storno_untuk: id,
			is_storno: "TRUE",
			dibuat_oleh: oleh,
			dibuat_pada: now.toISOString(),
		};
		await append(TAB_KONTRIBUSI, balik);
		return balik;
	}

	if (
		!bolehUbahStatusKontribusi(
			row.status,
			aksi.aksi === "verifikasi" ? "DIVERIFIKASI" : "DITOLAK",
		)
	) {
		throw new KontribusiStatusError(
			`Kontribusi berstatus ${row.status} tidak bisa diubah lagi.`,
		);
	}
	if (row.dibuat_oleh === oleh) {
		throw new KontribusiVerifikatorSendiriError(
			"Kontribusi sendiri tidak boleh diverifikasi sendiri. Minta pengurus lain.",
		);
	}

	const status = aksi.aksi === "verifikasi" ? "DIVERIFIKASI" : "DITOLAK";
	return updateBy(TAB_KONTRIBUSI, "id_kontribusi", id, {
		status,
		catatan_pengurus: aksi.aksi === "tolak" ? aksi.catatan_pengurus : "",
		diverifikasi_oleh: oleh,
		diverifikasi_pada: now.toISOString(),
	});
}

/**
 * Kontribusi satu donasi, untuk pengurus. Baris yang sudah dikoreksi DITAMPILKAN
 * (dicoret), bukan disembunyikan — itu bukti auditnya, pola sama dengan kas.
 */
export async function listKontribusi(
	idDonasi: string,
	idRt: string,
): Promise<Row[]> {
	await pastikanKolomKontribusi();
	const donasi = (await getAllOpsional(TAB_DONASI)).find(
		(r) => r.id_donasi === idDonasi,
	);
	if (!donasi || donasi.id_rt !== idRt)
		throw new DonasiNotFoundError("Donasi tidak ditemukan.");

	const rows = (await getAllOpsional(TAB_KONTRIBUSI)).filter(
		(k) => k.id_donasi === idDonasi,
	);
	return tandaiTercoret(rows).sort((a, b) =>
		(b.dibuat_pada || "").localeCompare(a.dibuat_pada || ""),
	);
}

/**
 * Daftar kontribusi mode "Semua RT" (superadmin tanpa pilih RT).
 *
 * RT ditentukan dari RECORD donasinya, bukan dari pilihan RT di header —
 * superadmin mode "Semua RT" tidak punya satu spreadsheet untuk dibaca.
 * Dipisah dari `listKontribusi` supaya jalur satu-RT tidak ikut berubah.
 */
export async function listKontribusiLintasRt(idDonasi: string): Promise<Row[]> {
	const donasi = await aggregateFlat(TAB_DONASI, undefined, true);
	if (!donasi.some((r) => r.id_donasi === idDonasi))
		throw new DonasiNotFoundError("Donasi tidak ditemukan.");
	const kontribusi = await aggregateFlat(TAB_KONTRIBUSI, undefined, true);
	const rows = kontribusi.filter((k) => k.id_donasi === idDonasi);
	return tandaiTercoret(rows).sort((a, b) =>
		(b.dibuat_pada || "").localeCompare(a.dibuat_pada || ""),
	);
}
