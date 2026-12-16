import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

/**
 * UJI NYATA jalur publik dokumen (Udi 2026-09-28).
 *
 * Keluhan asli: "setelah upload as public di /dokumen dia ngga muncul di
 * publik". Berkas ini membuktikan rantainya di route SEBENARNYA, bukan di
 * potongan kode: dokumen `publik` HARUS muncul untuk tamu, dan dokumen
 * `pengurus` HARUS tetap tidak terlihat.
 */

// `vi.hoisted` WAJIB: `vi.mock` diangkat ke atas file, jadi ia tidak bisa
// menutup variabel biasa. Versi pertama file ini memakai variabel `const`
// biasa, sehingga jalur SESI di mock `withSessionTenant` menerima `undefined`
// dan jalur tamu... sebenarnya lolos. Akibatnya `?rt=01` yang sah dibalas 404
// padahal route-nya benar — tes yang menipu, bukan bug produksi.
const { sesi } = vi.hoisted(() => ({ sesi: { user: null as unknown } }));
vi.mock("@/lib/auth", () => ({ auth: async () => sesi }));

// `resolvePublicTenant` menurunkan RT dari REGISTRY, dan registry membaca
// `SPREADSHEET_ID` — tanpa env ini ia melempar "Missing required env var",
// yang diterjemahkan `publicRoute` jadi 404. Itulah sebabnya tes versi pertama
// melihat 404 untuk `?rt=01` yang sah: env-nya hilang, bukan kodenya salah.
process.env.SPREADSHEET_ID ||= "sheet-uji";
process.env.NEXT_PUBLIC_RW ||= "03";

// Tiga dokumen: satu publik, satu warga, satu pengurus — persis kasus nyata.
const dokumen = [
	{
		idDokumen: "DOK-PUB",
		idRt: "01",
		judul: "Pengumuman Kerja Bakti",
		kategori: "umum",
		visibilitas: "publik",
		namaBerkas: "kerja-bakti.pdf",
		kunciObjek: "01/DOK-PUB.pdf",
		ukuran: 1024,
		tipe: "application/pdf",
		diunggahOleh: "pengurus@x.test",
		diunggahPada: "2026-09-27T00:00:00.000Z",
		jumlahUnduhan: 0,
		isAktif: true,
	},
	{
		idDokumen: "DOK-WRG",
		idRt: "01",
		judul: "Laporan Kas Internal",
		kategori: "keuangan",
		visibilitas: "warga",
		namaBerkas: "kas.pdf",
		kunciObjek: "01/DOK-WRG.pdf",
		ukuran: 2048,
		tipe: "application/pdf",
		diunggahOleh: "pengurus@x.test",
		diunggahPada: "2026-09-27T00:00:00.000Z",
		jumlahUnduhan: 0,
		isAktif: true,
	},
	{
		idDokumen: "DOK-PGR",
		idRt: "01",
		judul: "Notulen Rapat Pengurus",
		kategori: "umum",
		visibilitas: "pengurus",
		namaBerkas: "notulen.pdf",
		kunciObjek: "01/DOK-PGR.pdf",
		ukuran: 4096,
		tipe: "application/pdf",
		diunggahOleh: "pengurus@x.test",
		diunggahPada: "2026-09-27T00:00:00.000Z",
		jumlahUnduhan: 0,
		isAktif: true,
	},
];

vi.mock("@/lib/services/dokumen", async (importOriginal) => ({
	// Pola yang sama dipakai route.test.ts repo ini (donasi/saya, kas/publik):
	// mock hanya fungsi batas luar, sisanya dibiarkan asli. `kePublik` harus
	// ASLI — kalau ikut di-mock, tes berhenti menguji proyeksi publik yang
	// justru inti perbaikannya.
	...(await importOriginal<typeof import("@/lib/services/dokumen")>()),
	listDokumen: async () => dokumen,
	kuotaDokumen: async () => ({ jumlah: 3, bytes: 7168 }),
}));

vi.mock("@/lib/tenant/resolve", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/tenant/resolve")>()),
	// Jalur tamu TIDAK boleh menyentuh pagar sesi. Kalau route salah jalur,
	// tes langsung gagal — itu pagar yang memang kita inginkan.
	withSessionTenant: async () => {
		throw new Error("jalur tamu tidak boleh menyentuh withSessionTenant");
	},
}));

/**
 * KENAPA `public-route` TIDAK di-mock (pelajaran dari versi pertama file ini):
 *
 * Versi pertama mem-`vi.mock("@/lib/tenant/public-route")` padahal route hanya
 * mengimpor `publicRoute` DARI modul itu — sementara kelas galat
 * (`TenantTidakDikenal`) berasal dari `@/lib/tenant/resolve`. Mock itu
 * membuat kasus `?rt=01` yang SAH dibalas 404, seolah kode route rusak,
 * padahal mocknya yang menipu. Tes yang sulit dipercaya lebih buruk daripada
 * tidak ada tes, jadi sekarang `publicRoute` yang ASLI dipakai, dan yang
 * di-mock hanya batas luarnya: registry tenant + penyimpanan dokumen.
 *
 * `resolvePublicTenant` juga tidak di-mock lagi: registry asli sudah cukup,
 * dan RT 01/02 memang ada di sheet uji.
 */


const { GET } = await import("@/app/api/v1/dokumen/route");

const judul = async (url: string) => {
	const r = await GET(new Request(url));
	const teks = await r.text();
	// Cetak isi respons supaya kegagalan tidak jadi tebakan: 404 bisa datang
	// dari publicRoute ATAU dari route unduh/tenant, dan pesannya pembeda.
	if (r.status !== 200) console.log("RESP_404:", r.status, teks.slice(0, 200));
	const b = JSON.parse(teks) as {
		data: { dokumen: Array<{ judul: string }> } | null;
	};
	return { status: r.status, judul: (b.data?.dokumen ?? []).map((d) => d.judul) };
};

describe("GET /api/v1/dokumen — jalur PUBLIK (tanpa akun)", () => {
	beforeEach(() => {
		sesi.user = null;
	});

	it("tamu melihat dokumen `publik` — INI keluhan Udi yang harus sembuh", async () => {
		const { status, judul: hasil } = await judul(
			"https://x.test/api/v1/dokumen?rt=01",
		);
		expect(status).toBe(200);
		// Yang penting: dokumen publik MUNCUL (dulu tidak pernah, karena
		// `publik` bukan nilai yang sah dan route membalas 401).
		expect(hasil).toContain("Pengumuman Kerja Bakti");
	});

	it("tamu TIDAK melihat dokumen `warga` maupun `pengurus`", async () => {
		const { judul: hasil } = await judul("https://x.test/api/v1/dokumen?rt=01");
		expect(hasil).not.toContain("Laporan Kas Internal");
		expect(hasil).not.toContain("Notulen Rapat Pengurus");
	});

	it("tamu HANYA melihat dokumen publik (tepat satu dari tiga)", async () => {
		const { judul: hasil } = await judul("https://x.test/api/v1/dokumen?rt=01");
		expect(hasil).toEqual(["Pengumuman Kerja Bakti"]);
	});

	// DIUBAH 2026-09-28 (Udi): dulu tanpa `?rt=` tamu disuruh memilih RT lebih
	// dulu (`perluRt: true` + daftar kosong) — sisa FILTER PER RT yang kini
	// dibuang: "itu dokumen shared dokumen... jadi tidak usah ada filter per
	// RT". Sekarang daftar dibaca lintas RT, jadi tamu langsung melihat semua
	// dokumen publik tanpa langkah memilih.
	it("tanpa ?rt= tamu tetap dapat dokumen publik (tanpa wajib pilih RT)", async () => {
		const r = await GET(new Request("https://x.test/api/v1/dokumen"));
		expect(r.status).toBe(200);
		const b = (await r.json()) as {
			data: { perluRt?: boolean; dokumen: { judul: string }[] };
		};
		expect(b.data.perluRt).toBeUndefined();
		expect(b.data.dokumen.map((d) => d.judul)).toContain(
			"Pengumuman Kerja Bakti",
		);
	});

	// Dulu `?rt=99` dibalas 404 supaya tautan salah tidak menampilkan daftar
	// menyesatkan. Sejak tab `dokumen` jadi GLOBAL (keputusan Udi 2026-09-28),
	// tidak ada lagi RT yang bisa "salah": `?rt=` hanya sisa tautan lama dan
	// sengaja diabaikan, jadi 200 dengan daftar yang sama itu jawaban benar.
	it("?rt= tak dikenal tetap 200 — ?rt= sudah tidak dipakai menyaring", async () => {
		const r = await GET(new Request("https://x.test/api/v1/dokumen?rt=99"));
		expect(r.status).toBe(200);
		const b = (await r.json()) as { data: { dokumen: { judul: string }[] } };
		expect(b.data.dokumen.map((d) => d.judul)).toContain(
			"Pengumuman Kerja Bakti",
		);
	});

	it("tamu tidak pernah menyentuh jalur sesi", async () => {
		// Mock withSessionTenant sengaja melempar; kalau jalur tamu menyentuhnya,
		// tes ini gagal — bukti pagar sesi tidak bocor ke jalur publik.
		const r = await GET(new Request("https://x.test/api/v1/dokumen?rt=01"));
		expect(r.status).toBe(200);
	});
});
