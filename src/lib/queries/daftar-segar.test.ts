import { describe, expect, it, vi } from "vitest";

/**
 * Sisi KLIEN dari kelas bug "harus refresh dulu" (laporan 12 Sep).
 *
 * Server mengirim daftar segar di respons mutasi; hook harus MENULISNYA ke
 * cache react-query. Kalau tidak, halaman tetap menampilkan list lama sampai
 * pengguna reload sendiri.
 *
 * Yang juga dijaga: di mode "Semua RT" (rt = "") daftar di cache adalah
 * gabungan lintas-RT, sedangkan respons tulis hanya satu RT — helper WAJIB
 * tidak menyentuh cache di mode itu, atau RT lain hilang dari layar.
 */
const setQueryData = vi.fn();

vi.mock("@/lib/api/client", () => ({
	api: {},
	useRt: () => "01",
}));

vi.mock("@tanstack/react-query", () => ({
	useQuery: () => ({ data: [], isLoading: false, error: null }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ setQueryData, invalidateQueries: vi.fn() }),
}));

const { pakaiDaftarSegar } = await import("@/lib/queries/keluarga");

const qc = { setQueryData } as unknown as Parameters<
	typeof pakaiDaftarSegar
>[0];

describe("pakaiDaftarSegar — tulis daftar segar ke cache", () => {
	it("menulis ke key list ber-RT saat rt spesifik", () => {
		setQueryData.mockClear();
		const daftar = [{ id_keluarga: "KK02" }];
		pakaiDaftarSegar(qc, "keluarga", daftar, "01");
		expect(setQueryData).toHaveBeenCalledWith(
			["keluarga", "list", "01"],
			daftar,
		);
	});

	it("tabel warga memakai key-nya sendiri", () => {
		setQueryData.mockClear();
		const daftar = [{ id_warga: "W02" }];
		pakaiDaftarSegar(qc, "warga", daftar, "02");
		expect(setQueryData).toHaveBeenCalledWith(["warga", "list", "02"], daftar);
	});

	it('mode "Semua RT" (rt = "") TIDAK menimpa cache aggregate', () => {
		setQueryData.mockClear();
		pakaiDaftarSegar(qc, "keluarga", [{ id_keluarga: "KK02" }], "");
		// Cache aggregate memuat gabungan lintas-RT; menimpanya dengan satu RT
		// akan menyembunyikan RT lain.
		expect(setQueryData).not.toHaveBeenCalled();
	});

	it("daftar bukan array (respons tak terduga) → tidak menulis", () => {
		setQueryData.mockClear();
		pakaiDaftarSegar(qc, "keluarga", undefined, "01");
		pakaiDaftarSegar(qc, "keluarga", null, "01");
		pakaiDaftarSegar(qc, "keluarga", "bukan-array", "01");
		expect(setQueryData).not.toHaveBeenCalled();
	});
});
