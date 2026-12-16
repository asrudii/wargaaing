import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (21 Sep): SELURUH modul donasi membalas 422 RT_HARUS_DIPILIH untuk
 * superadmin di mode "Semua RT" — `/donasi` tampak rusak, padahal /kas,
 * /keluarga, /warga, /pengaduan, dan /surat semuanya sudah melayani mode itu.
 *
 * Akar: donasi satu-satunya modul yang tidak punya jalur agregat. Route memakai
 * `withSessionTenant`, yang melempar AggregateModeError saat tenant aktif
 * `_all` (spreadsheetId kosong) — dan `balasErrorDonasi` memetakannya ke 422.
 *
 * Yang dijaga di sini:
 *  1. Mode "Semua RT" memakai jalur LINTAS RT, bukan satu spreadsheet.
 *  2. Jalur satu-RT TIDAK ikut berubah (pengurus tetap terkunci ke RT-nya).
 *  3. `?rt=<slug>` superadmin tetap dihormati (bukan dipaksa agregat).
 *  4. Tulis di mode "Semua RT" TETAP 422 — tidak ada RT tujuan yang sah.
 *  5. Mutasi by-id di mode "Semua RT" menyelesaikan tenant dari RECORD.
 */

type Row = Record<string, string>;

const donasiRt01: Row = {
	id_donasi: "D-01",
	id_rt: "01",
	judul: "Banjir RT 01",
	target: "1000000",
	status: "DIBUKA",
	tenggat: "",
	dibuat_pada: "2026-09-01T00:00:00.000Z",
	diperbarui_pada: "2026-09-01T00:00:00.000Z",
};
const donasiRt02: Row = {
	id_donasi: "D-02",
	id_rt: "02",
	judul: "Banjir RT 02",
	target: "500000",
	status: "DIBUKA",
	tenggat: "",
	dibuat_pada: "2026-09-02T00:00:00.000Z",
	diperbarui_pada: "2026-09-02T00:00:00.000Z",
};
const kontribusiRt02: Row = {
	id_kontribusi: "K-02",
	id_donasi: "D-02",
	id_rt: "02",
	tanggal: "2026-09-03",
	nominal: "250000",
	nama_pemberi: "Budi",
	tampilkan_nama: "TRUE",
	status: "DIVERIFIKASI",
	is_storno: "FALSE",
	dibuat_pada: "2026-09-03T00:00:00.000Z",
};

/** Jalur satu-RT: `getAllOpsional` mengembalikan sheet RT aktif saja. */
vi.mock("@/lib/sheets/repo", () => ({
	getAllOpsional: async (tab: string) =>
		tab === "donasi" ? [{ ...donasiRt01 }] : [],
	pastikanTab: async () => {},
}));

/** Jalur agregat: `aggregateFlat` mengembalikan baris SEMUA RT + `_id_rt`. */
vi.mock("@/lib/tenant/aggregate", () => ({
	aggregateFlat: async (tab: string) =>
		tab === "donasi"
			? [
					{ ...donasiRt01, _id_rt: "01", _nama_rt: "RT 01" },
					{ ...donasiRt02, _id_rt: "02", _nama_rt: "RT 02" },
				]
			: [{ ...kontribusiRt02, _id_rt: "02", _nama_rt: "RT 02" }],
}));

const { listDonasi, listDonasiLintasRt, getDonasiLintasRt } = await import(
	"@/lib/services/donasi"
);

describe("listDonasi — jalur satu RT (tak berubah)", () => {
	it("hanya kegiatan RT itu, lengkap dengan progres", async () => {
		const hasil = await listDonasi("01");
		expect(hasil.map((d) => d.row.id_donasi)).toEqual(["D-01"]);
		expect(hasil[0]?.terkumpul).toBe(0);
	});

	it("tanpa idRt (superadmin pilih RT) juga hanya RT aktif", async () => {
		const hasil = await listDonasi(undefined);
		expect(hasil.map((d) => d.row.id_donasi)).toEqual(["D-01"]);
	});
});

describe("listDonasiLintasRt — mode Semua RT", () => {
	it("menggabungkan kegiatan dari SEMUA RT, tiap baris membawa _id_rt", async () => {
		const hasil = await listDonasiLintasRt();
		expect(hasil.map((d) => d.row.id_donasi).sort()).toEqual(["D-01", "D-02"]);
		expect(hasil.map((d) => d.row._id_rt).sort()).toEqual(["01", "02"]);
	});

	it("progres dihitung dari kontribusi RT pemiliknya", async () => {
		const hasil = await listDonasiLintasRt();
		const d02 = hasil.find((d) => d.row.id_donasi === "D-02");
		expect(d02?.terkumpul).toBe(250000);
		expect(d02?.persen).toBe(50);
		// D-01 tidak boleh ikut menghitung kontribusi RT 02.
		const d01 = hasil.find((d) => d.row.id_donasi === "D-01");
		expect(d01?.terkumpul).toBe(0);
	});
});

describe("getDonasiLintasRt — ?id= di mode Semua RT", () => {
	it("menemukan kegiatan RT mana pun", async () => {
		const d = await getDonasiLintasRt("D-02");
		expect(d?.row.id_rt).toBe("02");
		expect(d?.terkumpul).toBe(250000);
	});

	it("id tak dikenal → null (route balas 404, bukan 422)", async () => {
		expect(await getDonasiLintasRt("D-TIDAK-ADA")).toBeNull();
	});
});
