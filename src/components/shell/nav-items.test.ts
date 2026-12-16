import { describe, expect, it } from "vitest";
import {
	bottomItems,
	isActive,
	menuSurat,
	sections,
} from "@/components/shell/nav-items";

/** Semua kombinasi peran yang nyata ada di aplikasi. */
const PERAN = [
	{ nama: "warga", pengurus: false, superadmin: false, bisaApprove: false },
	{ nama: "pengurus", pengurus: true, superadmin: false, bisaApprove: false },
	{ nama: "ketua", pengurus: true, superadmin: false, bisaApprove: true },
	{ nama: "superadmin", pengurus: true, superadmin: true, bisaApprove: true },
] as const;

describe("bottom bar", () => {
	// BottomNav memotong di 4 (items.slice(0, 4)): item kelima hilang tanpa
	// jejak, jadi batas ini harus dijaga tes, bukan diingat.
	it.each(PERAN)("$nama punya maksimal 4 tab", (p) => {
		const tabs = bottomItems(p.pengurus, p.superadmin, p.bisaApprove);
		expect(tabs.length).toBeLessThanOrEqual(4);
		expect(tabs.length).toBeGreaterThan(0);
	});

	it.each(PERAN)("$nama: tab tidak ada yang kembar", (p) => {
		const href = bottomItems(p.pengurus, p.superadmin, p.bisaApprove).map(
			(t) => t.href,
		);
		expect(new Set(href).size).toBe(href.length);
	});

	it("warga dapat 3 tab: dashboard, surat, donasi", () => {
		// 2026-10-21 (Udi): "menu aduan warga di bottom navbar mobile ganti jadi
		// donasi". Aduan tetap ada di menu hub dashboard. Warga TIDAK dapat
		// Keluarga di bottom-bar (hanya pengurus & RW), jadi jumlahnya 3.
		const href = bottomItems(false, false, false).map((t) => t.href);
		expect(href).toEqual(["/dashboard", "/surat", "/donasi-warga"]);
	});

	it("Aduan TIDAK ada di bottom-bar peran mana pun", () => {
		// Udi 2026-10-21: "yaudah skip dulu aduannya" — dilepas juga dari
		// bottom-bar pengurus. Aduan tetap di menu hub dashboard & sidebar.
		for (const href of [
			bottomItems(false, false, false), // warga
			bottomItems(true, true, true), // pengurus
			bottomItems(false, false, false, false, true), // ketua RW
			bottomItems(false, true, false), // superadmin
		].map((items) => items.map((t) => t.href))) {
			expect(href).not.toContain("/aduan");
		}
	});

	it("ketua RW dapat 4 tab, setara ketua RT", () => {
		// Udi 2026-09-28: "bottom navbar ketua rw cuma dashboard dan surat?
		// harus sama kaya ketua RT". RW TIDAK dapat /aduan (aduan privat per
		// RT, PRD §7.3) — tab keempatnya /kas-rw, rekap gabungan wilayahnya.
		const href = bottomItems(false, false, false, false, true).map(
			(t) => t.href,
		);
		expect(href).toEqual(["/dashboard", "/surat", "/keluarga", "/kas-rw"]);
	});

	it("ketua RW tidak memakai tab aduan (aduan privat per RT)", () => {
		const href = bottomItems(false, false, false, false, true).map(
			(t) => t.href,
		);
		expect(href).not.toContain("/aduan");
	});

	it("pengurus dapat 4 tab: Donasi menggantikan Aduan", () => {
		// Udi 2026-10-21: "yaudah skip dulu aduannya" lalu "kalo dilepas yaudah
		// ganti pakai donasi aja" — jadi slot keempat diisi /donasi, bukan /aduan.
		const href = bottomItems(true, true, true).map((t) => t.href);
		expect(href).toEqual(["/dashboard", "/surat", "/keluarga", "/donasi"]);
		// Sub-halaman surat tidak boleh jadi tab sendiri.
		expect(href).not.toContain("/surat/saya");
		expect(href).not.toContain("/surat/antrean");
		expect(href).not.toContain("/formulir");
	});
});

describe("hub surat", () => {
	it("warga melihat Surat Saya dan Dokumen", () => {
		expect(menuSurat(false).map((m) => m.href)).toEqual([
			"/surat/saya",
			"/dokumen",
		]);
	});

	it("pengurus TIDAK dapat Surat Saya — hanya Antrean + Dokumen", () => {
		// Udi 2026-09-28: "pengurus ngga usah ada fitur ajukan surat, pengurus
		// hanya manage surat. approve dll".
		expect(menuSurat(true).map((m) => m.href)).toEqual([
			"/surat/antrean",
			"/dokumen",
		]);
	});

	it("rw juga tanpa Surat Saya", () => {
		expect(menuSurat(false, true).map((m) => m.href)).toEqual([
			"/surat/antrean",
			"/dokumen",
		]);
	});

	it("Surat Saya HANYA milik warga", () => {
		expect(menuSurat(false).map((m) => m.href)).toContain("/surat/saya");
		expect(menuSurat(true).map((m) => m.href)).not.toContain("/surat/saya");
		expect(menuSurat(true, true).map((m) => m.href)).not.toContain(
			"/surat/saya",
		);
		expect(menuSurat(false, true).map((m) => m.href)).not.toContain(
			"/surat/saya",
		);
	});

	// Satu jenis dokumen (Udi 2026-09-25): /formulir dan /dokumen/kelola
	// dihapus, digantikan /dokumen yang dipakai pengurus maupun warga.
	it("tidak lagi menyebut /formulir atau /dokumen/kelola", () => {
		for (const pengurus of [true, false]) {
			const hrefs = menuSurat(pengurus).map((m) => m.href);
			expect(hrefs).not.toContain("/formulir");
			expect(hrefs).not.toContain("/dokumen/kelola");
		}
	});

	it("Dokumen muncul untuk pengurus DAN warga", () => {
		expect(menuSurat(true).map((m) => m.href)).toContain("/dokumen");
		expect(menuSurat(false).map((m) => m.href)).toContain("/dokumen");
	});

	it("tiap menu hub punya label dan ikon", () => {
		for (const m of menuSurat(true)) {
			expect(m.label.length).toBeGreaterThan(0);
			expect(m.icon).toBeTruthy();
		}
	});
});

describe("bagian nav", () => {
	it("nav utama hanya menyebut /surat, bukan sub-halamannya", () => {
		const href = sections(true, true, true)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(href).toContain("/surat");
		expect(href).not.toContain("/surat/saya");
		expect(href).not.toContain("/surat/antrean");
	});

	it("tiap item punya href unik di seluruh nav", () => {
		for (const p of PERAN) {
			const href = sections(p.pengurus, p.superadmin, p.bisaApprove)
				.flatMap((s) => s.items)
				.map((i) => i.href);
			expect(new Set(href).size, p.nama).toBe(href.length);
		}
	});

	// Warga dapat kas READ-ONLY, dan itu harus halaman TERPISAH: /kas punya
	// jalur tulis + kolom operasional (PRD §6). Menautkan warga ke /kas akan
	// membuat mereka menabrak 403 dan melihat tombol yang tak berguna.
	it("warga dapat /kas-saya, bukan /kas", () => {
		const warga = sections(false, false, false)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(warga).toContain("/kas-saya");
		expect(warga).not.toContain("/kas");
	});

	it("pengurus dapat /kas (jalur tulis), bukan /kas-saya", () => {
		const pengurus = sections(true, false, true)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(pengurus).toContain("/kas");
		expect(pengurus).not.toContain("/kas-saya");
	});

	// RW mengurus wilayah lintas-RT (PRD §7.3): rekap GABUNGAN, tanpa jalur
	// tulis. /kas ber-scope satu RT — salah halaman untuknya.
	it("pengurus rw dapat /kas-rw (gabungan), bukan /kas", () => {
		const rw = sections(false, false, false, "", false, true)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(rw).toContain("/kas-rw");
		expect(rw).not.toContain("/kas");
	});

	it("warga TIDAK dapat /kas-rw — gabungan hanya untuk rw & superadmin", () => {
		const warga = sections(false, false, false)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(warga).not.toContain("/kas-rw");
	});

	// DIBALIK Udi 2026-09-28 ("bottom navbar ketua rw cuma dashboard dan surat?
	// harus sama kaya ketua RT"): /kas-rw DULU sengaja disingkirkan dari bottom
	// bar karena dianggap "dibuka bulanan, bukan tujuan harian". Ternyata rekap
	// kas wilayah itulah pekerjaan harian Ketua RW, jadi sekarang ia JUSTRU
	// salah satu dari 4 tabnya. Yang tetap dijaga: batas 4 tidak bocor, dan
	// `warga` tak ikut kebagian.
	it("kas rw MASUK bottom bar ketua RW, tapi batas 4 tetap", () => {
		const tabs = bottomItems(false, false, false, false, true);
		expect(tabs.length).toBeLessThanOrEqual(4);
		expect(tabs.map((t) => t.href)).toContain("/kas-rw");
	});

	it("kas rw tidak bocor ke bottom bar warga", () => {
		const tabs = bottomItems(false, false, false);
		expect(tabs.map((t) => t.href)).not.toContain("/kas-rw");
	});

	it("kas warga tidak masuk bottom bar (batas 4 tetap)", () => {
		const tabs = bottomItems(false, false, false);
		expect(tabs.map((t) => t.href)).not.toContain("/kas-saya");
	});

	// RW tak punya id_rt, dan /kas-saya + /donasi-warga + /donasi-saya semuanya
	// menyelesaikan RT dari sesi: menunya cuma mengantarnya ke layar "belum
	// terhubung ke RT mana pun". /kas-rw yang benar untuknya.
	it("pengurus rw TIDAK dapat menu keuangan per-RT", () => {
		const rw = sections(false, false, false, "", false, true)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(rw).not.toContain("/kas-saya");
		expect(rw).not.toContain("/donasi-warga");
		expect(rw).not.toContain("/donasi-saya");
		expect(rw).toContain("/kas-rw");
	});

	// Dokumen pindah ke dalam hub /surat (Udi 2026-09-24, "rapihkan menunya,
	// jangan redundant"): ia TIDAK boleh muncul lagi sebagai entri sendiri di
	// nav/kisi menu, supaya tidak jadi pintu kedua untuk urusan berkas.
	// Sejak 2026-09-25 satu halaman: /dokumen (dulu /dokumen/kelola).
	it("nav utama tidak menyebut /dokumen — tempatnya di hub surat", () => {
		const pengurus = sections(true, false, true)
			.flatMap((s) => s.items)
			.map((i) => i.href);
		expect(pengurus).not.toContain("/dokumen");
		expect(bottomItems(true, false, true).map((t) => t.href)).not.toContain(
			"/dokumen",
		);
	});

	// /donasi-saya dicapai dari tombol riwayat di halaman donasi, bukan baris
	// menu sendiri (Udi 2026-09-24). Rutenya tetap hidup untuk tautan notifikasi.
	it("/donasi-saya bukan entri nav untuk peran mana pun", () => {
		for (const p of PERAN) {
			const href = sections(
				p.pengurus,
				p.superadmin,
				p.bisaApprove,
				"",
				false,
				false,
			)
				.flatMap((s) => s.items)
				.map((i) => i.href);
			expect(href).not.toContain("/donasi-saya");
		}
	});

	it("menu donasi bernama 'Donasi' saja, di jalur pengurus maupun warga", () => {
		const label = (pengurus: boolean) =>
			sections(pengurus, false, false)
				.flatMap((s) => s.items)
				.find((i) => i.href.startsWith("/donasi"))?.label;
		expect(label(true)).toBe("Donasi");
		expect(label(false)).toBe("Donasi");
	});
});

describe("isActive", () => {
	it("dashboard cocok tepat, bukan prefix", () => {
		expect(isActive("/dashboard", "/dashboard")).toBe(true);
		expect(isActive("/dashboard/apa", "/dashboard")).toBe(false);
	});

	// Tab Surat harus tetap menyala saat pengguna berada di sub-halamannya,
	// termasuk /surat/cetak.
	it.each(["/surat", "/surat/saya", "/surat/antrean", "/surat/cetak"])(
		"tab /surat menyala di %s",
		(path) => {
			expect(isActive(path, "/surat")).toBe(true);
		},
	);

	it("/dokumen bukan bagian dari tab /surat", () => {
		expect(isActive("/dokumen", "/surat")).toBe(false);
	});

	it("pengurus rw dapat Manajemen Akun DAN Manajemen RT (keduanya lihat saja)", () => {
		const rw = sections(false, false, false, "", false, true).flatMap((s) =>
			s.items.map((i) => i.href),
		);
		expect(rw).toContain("/akun");
		expect(rw).toContain("/rt");
	});

	it("pengurus rw TIDAK dapat /pendaftar — dia tidak menyetujui akun (§4)", () => {
		const rw = sections(false, false, false, "", false, true).flatMap((s) =>
			s.items.map((i) => i.href),
		);
		expect(rw).not.toContain("/pendaftar");
	});

	it("warga TIDAK dapat /akun maupun /rt", () => {
		const warga = sections(false, false, false, "", false, false).flatMap((s) =>
			s.items.map((i) => i.href),
		);
		expect(warga).not.toContain("/akun");
		expect(warga).not.toContain("/rt");
	});

	it("ketua RT dapat /akun tapi BUKAN /rt (kelola akun ≠ kelola RT)", () => {
		const ketua = sections(true, false, true, "RT 01", true, false).flatMap(
			(s) => s.items.map((i) => i.href),
		);
		expect(ketua).toContain("/akun");
		expect(ketua).not.toContain("/rt");
	});
});
