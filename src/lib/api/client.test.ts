import { describe, expect, it } from "vitest";
import { ApiError, api, TIMEOUT_UNGGAH_MS } from "./client";

/**
 * Galat TANPA badan JSON (koneksi putus, timeout, 413 dari platform) dulu
 * menyisakan token mentah: `ApiError` jatuh ke `super(message ?? code)`, jadi
 * pengurus melihat tulisan "NETWORK" di dialog. Kontrak yang diuji di sini:
 * setiap `ApiError` yang keluar dari interceptor punya pesan yang bisa dibaca
 * manusia.
 *
 * Diuji lewat `api` sungguhan dengan adapter yang melempar, BUKAN dengan
 * memanggil konstruktornya langsung — supaya yang terbukti adalah jalur nyata
 * (interceptor → ApiError), bukan cuma bentuk kelasnya.
 */
function galat(init: {
	kode: string;
	response?: { status: number; data: unknown };
}) {
	return Object.assign(new Error("timeout of 15000ms exceeded"), {
		code: init.kode,
		config: { url: "/dokumen" },
		request: {},
		...(init.response ? { response: init.response } : {}),
	});
}

async function lewatInterceptor(e: unknown): Promise<ApiError> {
	const adapter = () => Promise.reject(e);
	try {
		await api.request({ url: "/dokumen", adapter });
	} catch (err) {
		return err as ApiError;
	}
	throw new Error("permintaan seharusnya gagal");
}

describe("ApiError: pesan untuk galat tanpa badan JSON", () => {
	it("koneksi putus (tanpa response) → kalimat koneksi, bukan 'NETWORK'", async () => {
		const e = await lewatInterceptor(galat({ kode: "ECONNABORTED" }));
		expect(e).toBeInstanceOf(ApiError);
		expect(e.status).toBe(0);
		expect(e.code).toBe("NETWORK");
		expect(e.message).not.toBe("NETWORK");
		expect(e.message).toContain("koneksi");
	});

	it("413 tanpa badan JSON → pesan ukuran berkas, bukan 'NETWORK'", async () => {
		const e = await lewatInterceptor(
			galat({ kode: "ERR_BAD_REQUEST", response: { status: 413, data: {} } }),
		);
		expect(e.status).toBe(413);
		expect(e.message).toContain("terlalu besar");
	});

	it("pesan dari server tetap MENANG atas pesan bawaan", async () => {
		const e = await lewatInterceptor(
			galat({
				kode: "ERR_BAD_REQUEST",
				response: {
					status: 415,
					data: {
						error: {
							code: "TIPE_TIDAK_DIIZINKAN",
							message: "Hanya PDF, JPG, atau PNG.",
						},
					},
				},
			}),
		);
		expect(e.message).toBe("Hanya PDF, JPG, atau PNG.");
	});

	it("status lain tanpa pesan tetap dapat kalimat, bukan kode", async () => {
		const e = await lewatInterceptor(
			galat({
				kode: "ERR_BAD_REQUEST",
				response: { status: 500, data: "boom" },
			}),
		);
		expect(e.message).not.toBe("NETWORK");
		expect(e.message.length).toBeGreaterThan(10);
	});
});

/**
 * Timeout axios mencakup pengiriman badan berkas. Kalau unggahan dokumen ikut
 * memakai timeout bawaan klien (15 s), berkas seukuran batas unggah di uplink
 * ~1,3 Mbps gugur di klien padahal server masih membacanya. Angka di sini
 * menjaga jarak itu tidak kembali hilang.
 */
describe("timeout unggah", () => {
	it("jauh di atas timeout bawaan klien (15 s)", () => {
		expect(TIMEOUT_UNGGAH_MS).toBeGreaterThan(60_000);
	});
});
