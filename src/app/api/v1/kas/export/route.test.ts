import { describe, expect, it, vi } from "vitest";

/**
 * Pin route ekspor CSV buku kas (PRD Kas & Iuran v1.0 §8).
 *
 * Yang dijaga:
 *  1. Guard SAMA dengan GET /kas: pengurus aktif + cakupan RT terdefinisi.
 *     Pengurus ber-id_rt kosong → 403 RT_BELUM_DIPILIH, BUKAN unduhan semua RT
 *     (kelas `00f6138`). Warga/pending → 403.
 *  2. Saringan yang diunduh = saringan yang dipilih (bulan/jenis/kategori/
 *     rentang) — kalau tidak, berkas yang diterima pengurus bukan yang dilihat.
 *  3. `dibuat_oleh` tidak pernah bocor ke CSV (keputusan privasi, §8).
 *  4. Nilai yang mengandung koma/kutip di-escape, dan ada BOM UTF-8.
 *  5. Mode "Semua RT" menambah kolom `rt`; mode RT tunggal tidak.
 */

let sesi: {
	email: string;
	role: string;
	idRt: string | null;
	status?: string;
} | null = null;

const sesiAktif = (email: string, role: string, idRt: string | null) => {
	sesi = { email, role, idRt, status: "aktif" };
};

let modeAggregate = false;
let listKasTerakhir: Record<string, string> | undefined;

vi.mock("@/lib/auth", () => ({
	auth: async () => (sesi ? { user: sesi } : null),
}));

vi.mock("@/lib/auth/roles", () => ({
	pengurusEfektif: (role: string, status?: string) =>
		["ketua", "sekretaris", "superadmin"].includes(role) &&
		(status === undefined || status === "aktif"),
	jangkauanSah: (role: string, idRt: string | null | undefined) =>
		role === "superadmin" || !!idRt,
}));

vi.mock("@/lib/services/kas", async () => {
	const actual =
		await vi.importActual<typeof import("@/lib/services/kas")>(
			"@/lib/services/kas",
		);
	return {
		...actual,
		listKas: async (filter?: Record<string, string>) => {
			listKasTerakhir = filter;
			return {
				rows: [
					{
						id_kas: "K1",
						tanggal: "2026-09-01",
						jenis: "MASUK",
						kategori: "IURAN",
						nominal: "100000",
						keterangan: "Iuran, bulan September",
						dibuat_oleh: "ketua@rt01.test",
					},
				],
				ringkasan: { saldo: 100000, masuk: 100000, keluar: 0 },
			};
		},
	};
});

vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async () => [
		{
			id_kas: "K1",
			tanggal: "2026-09-01",
			jenis: "MASUK",
			kategori: "IURAN",
			nominal: "100000",
			keterangan: 'Iuran "khusus"',
			_id_rt: "01",
			_nama_rt: "RT 01",
		},
		{
			id_kas: "K2",
			tanggal: "2026-09-02",
			jenis: "KELUAR",
			kategori: "OPERASIONAL",
			nominal: "40000",
			keterangan: "Beli lampu",
			_id_rt: "02",
			_nama_rt: "RT 02",
		},
		{
			// RT 03 menanam formula. Yang mengunduh di mode "Semua RT" adalah
			// RW/superadmin — jadi ini lintas batas kewenangan, bukan prank ke
			// diri sendiri.
			id_kas: "K3",
			tanggal: "2026-09-03",
			jenis: "KELUAR",
			kategori: "OPERASIONAL",
			nominal: "5000",
			keterangan: '=HYPERLINK("http://jahat.test","klik")',
			_id_rt: "03",
			_nama_rt: "RT 03",
		},
	],
}));

vi.mock("@/lib/tenant/context", () => ({
	runWithTenant: async (_t: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock("@/lib/tenant/resolve", () => ({
	withViewTenant: async (
		_req: Request,
		singleFn: () => Promise<unknown>,
		aggregateFn?: () => Promise<unknown>,
	) =>
		modeAggregate && aggregateFn && sesi?.role === "superadmin"
			? aggregateFn()
			: singleFn(),
	withSessionTenant: async (_req: Request, fn: () => Promise<unknown>) => fn(),
}));

const { GET } = await import("@/app/api/v1/kas/export/route");

const unduh = (qs = "") =>
	GET(new Request(`http://x/api/v1/kas/export${qs ? `?${qs}` : ""}`));

const teks = async (res: Response) => await res.text();

describe("GET /api/v1/kas/export", () => {
	it("menolak yang belum login (401)", async () => {
		sesi = null;
		modeAggregate = false;
		expect((await unduh()).status).toBe(401);
	});

	it("menolak warga (403)", async () => {
		sesiAktif("warga@rt01.test", "warga", "01");
		modeAggregate = false;
		expect((await unduh()).status).toBe(403);
	});

	it("menolak akun pending (403)", async () => {
		sesi = {
			email: "p@rt01.test",
			role: "ketua",
			idRt: "01",
			status: "pending",
		};
		modeAggregate = false;
		expect((await unduh()).status).toBe(403);
	});

	it("pengurus tanpa id_rt → 403 RT_BELUM_DIPILIH, bukan unduhan semua RT", async () => {
		sesiAktif("ketua@x.test", "ketua", "");
		modeAggregate = false;
		const res = await unduh();
		expect(res.status).toBe(403);
		const body = await res.json();
		expect(body.error.code).toBe("RT_BELUM_DIPILIH");
	});

	it("pengurus sah dapat CSV dengan Content-Type + Content-Disposition", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		const res = await unduh("bulan=2026-09");
		expect(res.status).toBe(200);
		expect(res.headers.get("Content-Type")).toContain("text/csv");
		expect(res.headers.get("Content-Disposition")).toContain("kas-2026-09.csv");
	});

	it("meneruskan saringan yang dipilih ke listKas (yang diunduh = yang dilihat)", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		listKasTerakhir = undefined;
		await unduh("bulan=2026-08&jenis=MASUK&kategori=IURAN&dari=2026-08-01");
		expect(listKasTerakhir).toMatchObject({
			bulan: "2026-08",
			jenis: "MASUK",
			kategori: "IURAN",
			dari: "2026-08-01",
		});
	});

	it("header kolom persis: tanggal, jenis, kategori, nominal, keterangan", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		const baris = (await teks(await unduh("bulan=2026-09"))).split("\r\n");
		expect(baris[0].replace("\uFEFF", "")).toBe(
			"tanggal,jenis,kategori,nominal,keterangan",
		);
	});

	it("TIDAK pernah membocorkan dibuat_oleh", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		const body = await teks(await unduh("bulan=2026-09"));
		expect(body).not.toContain("dibuat_oleh");
		expect(body).not.toContain("ketua@rt01.test");
	});

	it("meng-escape nilai yang mengandung koma dan kutip", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		const body = await teks(await unduh("bulan=2026-09"));
		expect(body).toContain('"Iuran, bulan September"');
	});

	it("diawali BOM UTF-8 supaya Excel membaca nama Indonesia", async () => {
		sesiAktif("ketua@rt01.test", "ketua", "01");
		modeAggregate = false;
		// Diperiksa di BYTE, bukan lewat text(): `Response.text()` memakai
		// "UTF-8 decode" yang MEMBUANG BOM menurut spec WHATWG, jadi
		// `text().startsWith("\uFEFF")` selalu false walau BOM-nya ada.
		const bytes = new Uint8Array(
			await (await unduh("bulan=2026-09")).arrayBuffer(),
		);
		expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
	});

	it("mode Semua RT menambah kolom rt + baris dari tiap RT", async () => {
		sesiAktif("boss@x.test", "superadmin", null);
		modeAggregate = true;
		const baris = (await teks(await unduh())).split("\r\n");
		expect(baris[0].replace("\uFEFF", "")).toBe(
			"tanggal,jenis,kategori,nominal,keterangan,rt",
		);
		expect(baris.join("\n")).toContain("RT 01");
		expect(baris.join("\n")).toContain("RT 02");
		expect(baris.join("\n")).toContain('"Iuran ""khusus"""');
		modeAggregate = false;
	});

	it("menetralkan sel yang dimulai karakter formula (lintas RT)", async () => {
		sesiAktif("boss@x.test", "superadmin", null);
		modeAggregate = true;
		const body = await teks(await unduh());
		// `=HYPERLINK(...)` dari RT 03 dijalankan Excel di mesin RW kalau
		// dibiarkan mentah. `\'` di depannya membuatnya jadi teks biasa.
		expect(body).toContain("'=HYPERLINK");
		// Tak ada satu pun sel (di awal baris atau setelah koma) yang dibuka
		// dengan `=`, dengan atau tanpa tanda kutip pembuka.
		expect(body).not.toMatch(/(^|\r\n|,)"?=/);
		modeAggregate = false;
	});
});
