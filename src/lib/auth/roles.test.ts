import { describe, expect, it } from "vitest";
import {
	bolehAgregatSemuaRt,
	bolehApprove,
	bolehApproveEfektif,
	bolehFiturWarga,
	bolehKelolaDokumenEfektif,
	bolehLihatKasRw,
	isPengurus,
	jangkauanSah,
	jangkauanSahWilayah,
	pengurusEfektif,
} from "@/lib/auth/roles";

/**
 * Lubang kewenangan yang ditutup di sini (audit 13 Sep): peran saja tidak
 * cukup. Akun `pending` yang mendaftar sebagai ketua tetap membawa
 * `role: "ketua"` di sheet, dan dulu itu sudah cukup untuk membaca seluruh
 * register RT-nya lewat `isPengurus` — tanpa satu pun guard memeriksa status.
 */
describe("kewenangan = peran + status akun", () => {
	it("pengurusEfektif butuh role pengurus DAN status aktif", () => {
		expect(pengurusEfektif("ketua", "aktif")).toBe(true);
		expect(pengurusEfektif("sekretaris", "aktif")).toBe(true);
		expect(pengurusEfektif("superadmin", "aktif")).toBe(true);

		expect(pengurusEfektif("ketua", "pending")).toBe(false);
		expect(pengurusEfektif("ketua", "ditolak")).toBe(false);
		expect(pengurusEfektif("superadmin", "pending")).toBe(false);
	});

	it("warga biasa tetap bukan pengurus walau aktif", () => {
		expect(pengurusEfektif("warga", "aktif")).toBe(false);
		expect(isPengurus("warga")).toBe(false);
	});

	/**
	 * Dokumen adalah berkas BERSAMA lintas RT: "itu dokumen shared dokumen.
	 * semua pengurus boleh manage. upload delete edit. termasuk ketua RW/RT."
	 * (Udi, 2026-09-28).
	 *
	 * `rw` sengaja TIDAK masuk `PENGURUS` (ia tak boleh memutuskan pendaftar /
	 * mengubah peran — PRD §4), tapi WAJIB boleh mengelola dokumen. Dulu ia
	 * ditolak 403 BUKAN_PENGURUS di modul dokumen — inilah bug-nya.
	 */
	it("rw boleh kelola dokumen, tapi tetap bukan pengurus register", () => {
		expect(bolehKelolaDokumenEfektif("rw", "aktif")).toBe(true);
		expect(isPengurus("rw")).toBe(false);
		expect(pengurusEfektif("rw", "aktif")).toBe(false);
	});

	it("bolehKelolaDokumenEfektif menghormati status akun", () => {
		expect(bolehKelolaDokumenEfektif("rw", "pending")).toBe(false);
		expect(bolehKelolaDokumenEfektif("rw", "ditolak")).toBe(false);
		expect(bolehKelolaDokumenEfektif("rw", "nonaktif")).toBe(false);
		expect(bolehKelolaDokumenEfektif("ketua", "aktif")).toBe(true);
		expect(bolehKelolaDokumenEfektif("sekretaris", "aktif")).toBe(true);
		expect(bolehKelolaDokumenEfektif("superadmin", "aktif")).toBe(true);
		expect(bolehKelolaDokumenEfektif("warga", "aktif")).toBe(false);
		expect(bolehKelolaDokumenEfektif(undefined, "aktif")).toBe(false);
	});

	it("role/status kosong tidak pernah memberi kewenangan", () => {
		expect(pengurusEfektif(undefined, undefined)).toBe(false);
		expect(pengurusEfektif(undefined, "aktif")).toBe(false);
		expect(pengurusEfektif("ketua", undefined)).toBe(false);
		expect(bolehApproveEfektif(undefined, undefined)).toBe(false);
	});

	it("bolehApproveEfektif = bolehApprove + aktif (warga hanya approve)", () => {
		expect(bolehApproveEfektif("ketua", "aktif")).toBe(true);
		expect(bolehApproveEfektif("ketua", "pending")).toBe(false);
		expect(bolehApproveEfektif("warga", "aktif")).toBe(false);
		// Superadmin bootstrap dari env selalu "aktif"; kalau kolom status-nya
		// diubah manual jadi non-aktif, ia tidak boleh tetap menyetujui.
		expect(bolehApproveEfektif("superadmin", "ditolak")).toBe(false);
	});

	it("isPengurus/bolehApprove mentah tetap murni soal peran", () => {
		// Dijaga supaya pembaca berikutnya tahu keduanya BUKAN guard akses.
		expect(isPengurus("ketua")).toBe(true);
		expect(bolehApprove("sekretaris")).toBe(true);
	});
});

/**
 * REGRESI (review 13 Sep): `""`/`null` id_rt dibaca sebagai "lihat semua" oleh
 * SEMUA peran di `dalamJangkauan()`, `listRegistrasiPending()`, dan badge
 * pending-count. Akibatnya Ketua yang diangkat tanpa memilih RT melihat —
 * dan memutuskan — akun lintas RT.
 *
 * `jangkauanSah` memisahkan "siapa" (peran+status) dari "sejauh mana"
 * (id_rt terdefinisi). Pengelola aplikasi tetap global; peran lain wajib
 * ber-id_rt.
 */
describe("jangkauanSah — cakupan data wajib terdefinisi", () => {
	it("pengelola aplikasi (superadmin tanpa id_rt) boleh global", () => {
		expect(jangkauanSah("superadmin", null)).toBe(true);
		expect(jangkauanSah("superadmin", "")).toBe(true);
	});

	it("pengurus tanpa id_rt TIDAK boleh global", () => {
		expect(jangkauanSah("ketua", null)).toBe(false);
		expect(jangkauanSah("ketua", "")).toBe(false);
		expect(jangkauanSah("sekretaris", null)).toBe(false);
	});

	it("pengurus ber-id_rt boleh, superadmin ber-id_rt juga", () => {
		expect(jangkauanSah("ketua", "01")).toBe(true);
		expect(jangkauanSah("superadmin", "01")).toBe(true);
	});

	it("id_rt kosong TIDAK pernah global, peran apa pun", () => {
		// Warga tak pernah sampai ke guard ini (ditolak guard peran lebih
		// dulu), tapi kontraknya harus tetap fail-closed kalau dipanggil.
		expect(jangkauanSah("warga", null)).toBe(false);
		expect(jangkauanSah("warga", "")).toBe(false);
		expect(jangkauanSah("ketua", null)).toBe(false);
		expect(jangkauanSah("sekretaris", "")).toBe(false);
	});

	it("fungsi ini soal CAKUPAN, bukan peran — warga ber-id_rt punya jangkauan", () => {
		// Yang menolak warga adalah guard peran (`bolehKelolaAkunEfektif`),
		// bukan `jangkauanSah`. Menggabungkan keduanya membuat pesan error
		// "RT belum dipilih" muncul untuk warga — menyesatkan.
		expect(jangkauanSah("warga", "01")).toBe(true);
	});
});

/**
 * `bolehAgregatSemuaRt` — siapa yang boleh masuk jalur "Semua RT" (PRD Role
 * RW §6). Dipisah dari "punya id_rt atau tidak" karena `rw` juga tak punya
 * id_rt; tanpa fungsi ini `rw` mewarisi cakupan seluruh registry.
 */
describe("bolehAgregatSemuaRt — peran eksplisit, bukan id_rt kosong", () => {
	it("superadmin boleh (pengelola aplikasi)", () => {
		expect(bolehAgregatSemuaRt("superadmin")).toBe(true);
	});

	it("rw TIDAK boleh — inilah yang menutup kebocoran lintas-RW", () => {
		expect(bolehAgregatSemuaRt("rw")).toBe(false);
	});

	it("peran per-RT & warga tidak boleh", () => {
		expect(bolehAgregatSemuaRt("ketua")).toBe(false);
		expect(bolehAgregatSemuaRt("sekretaris")).toBe(false);
		expect(bolehAgregatSemuaRt("warga")).toBe(false);
	});

	it("peran kosong/tak terbaca → fail-closed", () => {
		expect(bolehAgregatSemuaRt(undefined)).toBe(false);
		expect(bolehAgregatSemuaRt(null)).toBe(false);
		expect(bolehAgregatSemuaRt("")).toBe(false);
	});
});

/**
 * Dua gerbang jalur `rw` (rekap gabungan, PRD §7.3).
 *
 * Peran `rw` adalah peran PERTAMA yang aktif tapi tanpa `id_rt` — kombinasi
 * yang belum pernah ada sebelumnya. Karena itu ia diuji di sini, bukan lewat
 * browser: callback `jwt` menimpa klaim cookie dari baris sheet, jadi sesi uji
 * berperan `rw` tak bisa dibuat (email env selalu jadi superadmin).
 */
describe("bolehLihatKasRw", () => {
	it("rw boleh", () => {
		expect(bolehLihatKasRw("rw")).toBe(true);
	});

	it("superadmin boleh (dia sudah lihat semua RT)", () => {
		expect(bolehLihatKasRw("superadmin")).toBe(true);
	});

	it("warga TIDAK boleh — buku RW bukan bukunya", () => {
		expect(bolehLihatKasRw("warga")).toBe(false);
	});

	it("pengurus RT TIDAK boleh — gabungan bukan kewenangan RT", () => {
		expect(bolehLihatKasRw("ketua")).toBe(false);
		expect(bolehLihatKasRw("sekretaris")).toBe(false);
	});

	it("tanpa peran TIDAK boleh (fail-closed)", () => {
		expect(bolehLihatKasRw(undefined)).toBe(false);
	});
});

describe("bolehFiturWarga", () => {
	it("warga & pengurus RT boleh — mereka punya RT sendiri", () => {
		expect(bolehFiturWarga("warga")).toBe(true);
		expect(bolehFiturWarga("sekretaris")).toBe(true);
		expect(bolehFiturWarga("ketua")).toBe(true);
	});

	it("rw TIDAK boleh — tak punya id_rt idKeluargaTerkait", () => {
		// Dulu jalur ini menabrak `withViewTenant` → 500, bukan 403.
		expect(bolehFiturWarga("rw")).toBe(false);
	});

	it("superadmin BOLEH — rute ini memang punya cabang superadmin", () => {
		// Sengaja: guard ini clamp MINIMAL. Ia hanya mencabut `rw`. Kalau ia
		// ikut mencabut superadmin, kita merusak rute yang sudah bekerja —
		// dan "jangan break superadmin" adalah syarat mati.
		expect(bolehFiturWarga("superadmin")).toBe(true);
	});

	it("hanya `rw` yang dicabut — peran lain tak berubah", () => {
		// Daftar eksplisit: kalau peran baru ditambahkan nanti, test ini
		// memaksa pemiliknya memutuskan sadar, bukan mewarisi default.
		expect(bolehFiturWarga("warga")).toBe(true);
		expect(bolehFiturWarga("sekretaris")).toBe(true);
		expect(bolehFiturWarga("ketua")).toBe(true);
		expect(bolehFiturWarga("superadmin")).toBe(true);
		expect(bolehFiturWarga("rw")).toBe(false);
	});

	it("tanpa peran TIDAK boleh (fail-closed)", () => {
		expect(bolehFiturWarga(undefined)).toBe(false);
	});
});

/**
 * `jangkauanSahWilayah` — laporan Udi 1 Okt: "gagal memuat donasi di akun rw".
 *
 * `rw` pengawas WILAYAH; wilayahnya dari env (`lib/tenant/rw.ts:rwAkunSesi`),
 * jadi `id_rt` kosong itu normal. Akun uji `contoh.rw@uji.local` (staging) dan
 * `rw.01@uji.local` (produksi) dua-duanya ber-`id_rt` kosong → `jangkauanSah`
 * menolak keduanya, dan `bolehKelolaDonasiEfektif` tak pernah dievaluasi.
 *
 * Yang DIJAGA di sini: `jangkauanSah` sendiri TIDAK ikut dilonggarkan —
 * `users`, `registrasi`, `users/pending-count` harus tetap menolak `rw`
 * (PRD §4). Kalau suatu hari ada yang menyatukan kedua fungsi ini, test
 * di bawah langsung merah.
 */
describe("jangkauanSahWilayah — rw tanpa id_rt tetap sah", () => {
	it("rw tanpa id_rt BOLEH (wilayahnya dari env, bukan id_rt)", () => {
		expect(jangkauanSahWilayah("rw", null)).toBe(true);
		expect(jangkauanSahWilayah("rw", "")).toBe(true);
	});

	it("rw ber-id_rt juga boleh (tak ada regresi)", () => {
		expect(jangkauanSahWilayah("rw", "01")).toBe(true);
	});

	it("pengurus tanpa id_rt TETAP ditolak", () => {
		expect(jangkauanSahWilayah("ketua", null)).toBe(false);
		expect(jangkauanSahWilayah("sekretaris", "")).toBe(false);
		expect(jangkauanSahWilayah(undefined, null)).toBe(false);
	});

	it("jalur RT tak berubah: pengurus ber-id_rt boleh", () => {
		expect(jangkauanSahWilayah("ketua", "01")).toBe(true);
		expect(jangkauanSahWilayah("superadmin", null)).toBe(true);
	});

	it("`jangkauanSah` TIDAK ikut dilonggarkan untuk rw", () => {
		expect(jangkauanSah("rw", null)).toBe(false);
		expect(jangkauanSah("rw", "")).toBe(false);
	});
});
