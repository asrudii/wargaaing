import { describe, expect, it, vi } from "vitest";

/**
 * Pin jalur BUKU KAS RW.
 *
 * DIUBAH Udi 2026-09-28: "kas rw itu harus punya sendiri, bukan gabungan kas
 * dari RT. ganti jadi private untuk RW seperti per RT. jadi RW juga punya kas.
 * bisa nambah keluar yang tidak melibatkan RT."
 *
 * Uji 28 Sep (sebelum perubahan) memaku `GET /kas/rw` sebagai REKAP GABUNGAN
 * yang membaca tab `kas` tiap RT lalu menyaringnya ke RW yang sama
 * (`listKasRw(daftarIdRt, …)`). Model itu sudah tidak ada: buku RW kini satu tab
 * miliknya sendiri (`kas_rw` di sheet management).
 *
 * Yang DIWARISI dari uji lama adalah PAGAR-nya, dan itu tetap diuji di sini:
 * tanpa sesi 401; warga/ketua/sekretaris 403; `rw` non-aktif 403. Yang baru:
 * buku RW kini bisa DITULIS, jadi pagar tulis pun harus seketat pagar baca —
 * kalau tidak, siapa pun yang bisa membaca akan bisa mencatat uang.
 */

let sesi: { email: string; role: string; status: string } | null = null;
const listTerakhir = vi.fn();
const catatTerakhir = vi.fn();
const koreksiTerakhir = vi.fn();
let koreksiHasil: "ok" | "takAda" | "sudah" = "ok";

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: { ...sesi, idRt: null } } : null),
}));

vi.mock("@/lib/services/kas", async (orig) => ({
	...(await orig<typeof import("@/lib/services/kas")>()),
	listKasRwSendiri: (...a: unknown[]) => {
		listTerakhir(...a);
		return Promise.resolve({ rows: [], saldo: 0, masuk: 0, keluar: 0 });
	},
	catatKasRw: (...a: unknown[]) => {
		catatTerakhir(...a);
		return Promise.resolve({ id_kas: "k1" });
	},
	koreksiKasRw: (...a: unknown[]) => {
		koreksiTerakhir(...a);
		if (koreksiHasil === "takAda") {
			return Promise.reject(new KasNotFoundError("Transaksi tidak ditemukan."));
		}
		if (koreksiHasil === "sudah") {
			return Promise.reject(
				new KasSudahStornoError("Transaksi ini sudah dikoreksi."),
			);
		}
		return Promise.resolve({ asli: { id_kas: "k1" }, balik: { id_kas: "k2" } });
	},
}));

const { GET, POST, PATCH } = await import("./route");
// Kelas galat diambil dari modul ASLI yang sudah dimuat — kalau diambil di
// dalam `vi.mock` lewat `require`, kelasnya instance yang BERBEDA dan
// `instanceof` di route tidak cocok (galatnya jadi 500, bukan 404/409).
const { KasNotFoundError, KasSudahStornoError } = await import(
	"@/lib/services/kas"
);

function sesiAktif(email: string, role: string) {
	sesi = { email, role, status: "aktif" };
	listTerakhir.mockClear();
	catatTerakhir.mockClear();
	koreksiTerakhir.mockClear();
}

const URL = "http://l/api/v1/kas/rw";

const BADAN_SAH = {
	tanggal: "2026-09-28",
	jenis: "KELUAR",
	kategori: "OPERASIONAL",
	nominal: 50_000,
	keterangan: "Rapat RW",
};

async function get(qs = "") {
	return GET(new Request(`${URL}${qs}`));
}
async function post(body: unknown) {
	return POST(
		new Request(URL, { method: "POST", body: JSON.stringify(body) }) as never,
	);
}
async function patch(qs: string, body: unknown = {}) {
	return PATCH(
		new Request(`${URL}${qs}`, {
			method: "PATCH",
			body: JSON.stringify(body),
		}) as never,
	);
}

describe("pagar buku kas RW — BACA", () => {
	it("tanpa sesi → 401", async () => {
		sesi = null;
		expect((await get()).status).toBe(401);
	});

	it("warga TIDAK boleh → 403", async () => {
		sesiAktif("warga@x.test", "warga");
		expect((await get()).status).toBe(403);
	});

	it("ketua RT TIDAK boleh — buku RW bukan milik RT", async () => {
		sesiAktif("ketua@x.test", "ketua");
		expect((await get()).status).toBe(403);
	});

	it("sekretaris TIDAK boleh → 403", async () => {
		sesiAktif("sek@x.test", "sekretaris");
		expect((await get()).status).toBe(403);
	});

	it("rw BELUM aktif → 403 (peran tanpa status tak berhak apa pun)", async () => {
		sesi = { email: "rw@x.test", role: "rw", status: "pending" };
		expect((await get()).status).toBe(403);
	});

	it("rw aktif boleh, dan TIDAK menyentuh tab kas RT mana pun", async () => {
		sesiAktif("rw@x.test", "rw");
		const res = await get();
		expect(res.status).toBe(200);
		// Argumennya hanya filter — buku RW tak butuh daftar RT.
		expect(listTerakhir).toHaveBeenCalledTimes(1);
		expect(listTerakhir.mock.calls[0]).toHaveLength(1);
		expect(listTerakhir.mock.calls[0][0]).toEqual({});
	});

	it("superadmin boleh", async () => {
		sesiAktif("sa@x.test", "superadmin");
		expect((await get()).status).toBe(200);
	});

	it("filter bulan/jenis diteruskan, `id_rt` TIDAK ikut (bukan cakupan lagi)", async () => {
		sesiAktif("rw@x.test", "rw");
		await get("?bulan=2026-09&jenis=KELUAR&id_rt=rt05");
		expect(listTerakhir.mock.calls[0][0]).toEqual({
			bulan: "2026-09",
			jenis: "KELUAR",
		});
	});
});

describe("pagar buku kas RW — TULIS (POST/PATCH)", () => {
	it("POST tanpa sesi → 401", async () => {
		sesi = null;
		expect((await post(BADAN_SAH)).status).toBe(401);
	});

	it("POST sebagai warga → 403, dan service TIDAK dipanggil", async () => {
		sesiAktif("warga@x.test", "warga");
		expect((await post(BADAN_SAH)).status).toBe(403);
		expect(catatTerakhir).not.toHaveBeenCalled();
	});

	it("POST sebagai ketua RT → 403 — ini inti permintaannya", async () => {
		sesiAktif("ketua@x.test", "ketua");
		expect((await post(BADAN_SAH)).status).toBe(403);
		expect(catatTerakhir).not.toHaveBeenCalled();
	});

	it("PATCH sebagai sekretaris → 403", async () => {
		sesiAktif("sek@x.test", "sekretaris");
		expect((await patch("?id=k1")).status).toBe(403);
		expect(koreksiTerakhir).not.toHaveBeenCalled();
	});

	it("POST rw aktif → 201 dan mencatat atas nama akun itu", async () => {
		sesiAktif("rw@x.test", "rw");
		const res = await post(BADAN_SAH);
		expect(res.status).toBe(201);
		expect(catatTerakhir.mock.calls[0][1]).toBe("rw@x.test");
	});

	it("POST nominal 0 → 422, tidak sampai ke service", async () => {
		sesiAktif("rw@x.test", "rw");
		const res = await post({ ...BADAN_SAH, nominal: 0 });
		expect(res.status).toBe(422);
		expect(catatTerakhir).not.toHaveBeenCalled();
	});

	it("POST kategori tak cocok jenis → 422", async () => {
		sesiAktif("rw@x.test", "rw");
		const res = await post({
			...BADAN_SAH,
			jenis: "MASUK",
			kategori: "KEGIATAN",
		});
		expect(res.status).toBe(422);
	});

	it("PATCH tanpa ?id= → 422", async () => {
		sesiAktif("rw@x.test", "rw");
		expect((await patch("")).status).toBe(422);
	});

	it("PATCH id tak ada → 404", async () => {
		sesiAktif("rw@x.test", "rw");
		koreksiHasil = "takAda";
		expect((await patch("?id=k9")).status).toBe(404);
		koreksiHasil = "ok";
	});

	it("PATCH dua kali atas baris yang sama → 409 (klik dobel tak mengubah saldo 2x)", async () => {
		sesiAktif("rw@x.test", "rw");
		koreksiHasil = "sudah";
		expect((await patch("?id=k1")).status).toBe(409);
		koreksiHasil = "ok";
	});
});
