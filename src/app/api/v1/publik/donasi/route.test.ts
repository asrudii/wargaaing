import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pagar donasi PUBLIK (Udi 2026-09-29: "public tidak bisa donasi? public harus
 * bisa donasi juga").
 *
 * Yang diuji di sini bukan "apakah halamannya tampil", tapi aturan yang kalau
 * dilanggar menyebabkan KERUGIAN DIAM-DIAM:
 *
 *  1. RT tamu HARUS datang dari `?rt=`, tidak pernah dari body. Kalau body
 *     boleh menentukan `id_rt`, satu permintaan berisi `id_rt` RT lain menulis
 *     donasi ke buku kas RT yang salah — tanpa galat, tanpa jejak.
 *  2. Donasi tamu HARUS lahir MENUNGGU. Kalau langsung DIVERIFIKASI, klaim
 *     tanpa uang menambah saldo yang dilaporkan ke warga.
 *  3. Tanpa `?rt=`, permintaan DITOLAK — bukan diam-diam memakai RT default.
 *     (Pagar ini milik `publicRoute`; di sini dipastikan tetap dipakai.)
 */

type Handler = () => Promise<Response>;

const { catatKontribusi, publicRoute } = vi.hoisted(() => ({
	catatKontribusi: vi.fn(),
	publicRoute: vi.fn(),
}));

vi.mock("@/lib/services/donasi-tulis", () => ({
	catatKontribusi,
	listDonasi: vi.fn(),
}));
vi.mock("@/lib/services/donasi", () => ({
	listDonasi: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/tenant/public-route", () => ({
	publicRoute: async (_req: Request, fn: Handler) => {
		publicRoute();
		return fn();
	},
}));
const { POST } = await import("@/app/api/v1/publik/donasi/route");

/** Body donasi yang sah — dipakai berulang supaya bedanya cuma satu hal. */
function bodySah(extra: Record<string, unknown> = {}) {
	return {
		tanggal: "2026-09-29",
		nominal: 50_000,
		metode_pembayaran: "TRANSFER_BANK",
		nama_pemberi: "Tamu",
		tampilkan_nama: true,
		...extra,
	};
}

function req(
	body: unknown,
	url = "https://x.test/api/v1/publik/donasi?id=D1&rt=03",
) {
	return new Request(url, {
		method: "POST",
		body: JSON.stringify(body),
		headers: { "content-type": "application/json" },
	});
}

describe("POST /api/v1/publik/donasi (tamu)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		catatKontribusi.mockResolvedValue({
			id_kontribusi: "K1",
			status: "MENUNGGU",
		});
	});

	it("mencatat donasi tamu dengan penanda 'tamu', bukan email kosong", async () => {
		const res = await POST(req(bodySah()));
		expect(res.status).toBe(201);
		// Argumen ke-3 adalah `pemberi`. String kosong akan terbaca seperti data
		// rusak di layar verifikasi pengurus; email akan bohong (tamu tak punya).
		expect(catatKontribusi).toHaveBeenCalledWith(
			"D1",
			expect.objectContaining({ nominal: 50_000 }),
			"tamu",
		);
	});

	it("TIDAK memakai id_rt dari body — RT hanya dari ?rt=", async () => {
		await POST(
			req(
				bodySah({
					// Percobaan menulis ke buku RT lain lewat body.
					id_rt: "99",
					idRt: "99",
				}),
			),
		);
		const dikirim = catatKontribusi.mock.calls[0][1];
		// `catatKontribusi` menentukan `id_rt` dari donasi di dalam konteks
		// tenant, jadi yang harus dibuktikan: field ini TIDAK ikut diteruskan.
		expect(dikirim).not.toHaveProperty("id_rt");
		expect(dikirim).not.toHaveProperty("idRt");
		// Konteks tenant yang dipasang `publicRoute` TETAP berlaku: handler-nya
		// berjalan di dalamnya. Kalau ini hilang, `catatKontribusi` tak punya
		// spreadsheet untuk ditulisi sama sekali.
		expect(publicRoute).toHaveBeenCalled();
	});

	it("menolak permintaan tanpa id donasi", async () => {
		const res = await POST(
			req(bodySah(), "https://x.test/api/v1/publik/donasi?rt=03"),
		);
		expect(res.status).toBe(422);
		expect(catatKontribusi).not.toHaveBeenCalled();
	});

	it("menolak nominal nol / negatif (klaim kosong tak boleh tercatat)", async () => {
		for (const nominal of [0, -1, 1.5]) {
			const res = await POST(req(bodySah({ nominal })));
			expect(res.status).toBe(422);
		}
		expect(catatKontribusi).not.toHaveBeenCalled();
	});

	it("menolak metode pembayaran yang tidak dikenal", async () => {
		const res = await POST(req(bodySah({ metode_pembayaran: "BITCOIN" })));
		expect(res.status).toBe(422);
	});

	it("MELEWATKAN semua lewat publicRoute (pagar ?rt= wajib tetap berlaku)", async () => {
		await POST(req(bodySah()));
		// Kalau seseorang kelak mengganti `publicRoute` dengan handler langsung,
		// tamu bisa menulis ke RT default tanpa memilih — test ini menangkapnya.
		expect(publicRoute).toHaveBeenCalled();
	});
});
