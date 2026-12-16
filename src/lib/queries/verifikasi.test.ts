import { describe, expect, it, vi } from "vitest";

/**
 * REGRESI (laporan 12 Sep): "data stuck tidak update di list setujui kk,
 * seperti tidak ada action apapun setelah click".
 *
 * Interceptor respons di lib/api/client.ts sudah membuka envelope
 * `{ data, error }` → `data`. Kode yang membaca `res.data.data` membukanya DUA
 * KALI: `.data` pertama `undefined`, `.data` kedua melempar TypeError di dalam
 * mutationFn. Karena lemparan terjadi sebelum resolve, `onSuccess` tak pernah
 * jalan — tidak ada toast, tidak ada invalidate, antrean tampak diam.
 *
 * `kirimVerifikasi` diekstrak dari hook supaya bisa diuji tanpa React (repo ini
 * tidak punya testing-library/jsdom).
 */
const postMock = vi.fn();

vi.mock("@/lib/api/client", () => ({
	// Sama seperti setelah interceptor: payload yang SUDAH dibuka, bukan
	// AxiosResponse bersarang.
	api: { post: (...args: unknown[]) => postMock(...args) },
	useRt: () => "01",
}));

vi.mock("@/lib/queries/keluarga", () => ({
	pakaiDaftarSegar: vi.fn(),
}));

const { kirimVerifikasi } = await import("@/lib/queries/verifikasi");

describe("kirimVerifikasi — kontrak envelope", () => {
	it("meneruskan payload yang sudah dibuka, tidak melempar", async () => {
		const payload = {
			ok: true,
			tautan: null,
			daftar: [{ id_keluarga: "KK01" }],
		};
		postMock.mockResolvedValue(payload);

		const hasil = await kirimVerifikasi({ id: "KK01", aksi: "verifikasi" });

		// Kalau kode membaca `.data.data`, hasilnya undefined lalu melempar.
		expect(hasil.ok).toBe(true);
		expect(hasil.daftar).toEqual(payload.daftar);
		expect(postMock).toHaveBeenCalledWith("/verifikasi/KK01", {
			aksi: "verifikasi",
		});
	});

	it("aksi perbaikan mengirim catatan dan mengembalikan tautan", async () => {
		postMock.mockResolvedValue({
			ok: true,
			tautan: "https://x.test/perbaikan/T",
			daftar: [],
		});

		const hasil = await kirimVerifikasi({
			id: "KK02",
			aksi: "perbaikan",
			catatan: "NIK salah",
		});

		expect(hasil.tautan).toBe("https://x.test/perbaikan/T");
		expect(postMock).toHaveBeenCalledWith("/verifikasi/KK02", {
			aksi: "perbaikan",
			catatan: "NIK salah",
		});
	});
});
