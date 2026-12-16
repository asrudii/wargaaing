import { describe, expect, it, vi } from "vitest";
import { denganRetryKuota, kuotaHabis } from "./retry-sheets";

/**
 * Kuota Sheets (60 read/menit) muncul sebagai 429 dan berbalik sangat cepat,
 * jadi mengulang hampir selalu berhasil — asal HANYA kuota yang diulang.
 * Error lain (range salah, izin) harus diteruskan supaya bug tidak tersembunyi
 * di balik retry.
 */

const errKuota = () =>
	Object.assign(new Error("Quota exceeded for quota metric 'Read requests'"), {
		code: 429,
		response: {
			status: 429,
			data: { error: { status: "RESOURCE_EXHAUSTED" } },
		},
		logika: true,
	});

const errBiasa = () =>
	Object.assign(new Error("Unable to parse range: keluaraga"), { code: 400 });

describe("kuotaHabis", () => {
	it("mengenali 429 dari bentuk mana pun yang dipakai googleapis", () => {
		expect(kuotaHabis({ code: 429 })).toBe(true);
		expect(kuotaHabis({ status: 429 })).toBe(true);
		expect(kuotaHabis({ statusCode: 429 })).toBe(true);
		expect(kuotaHabis({ response: { status: 429 } })).toBe(true);
		expect(kuotaHabis({ code: "RESOURCE_EXHAUSTED" })).toBe(true);
		expect(
			kuotaHabis({
				response: { data: { error: { status: "RESOURCE_EXHAUSTED" } } },
			}),
		).toBe(true);
		expect(kuotaHabis(errKuota())).toBe(true);
	});

	it("TIDAK menandai error lain sebagai kuota", () => {
		expect(kuotaHabis(errBiasa())).toBe(false);
		expect(kuotaHabis(new Error("Unable to parse range"))).toBe(false);
		expect(kuotaHabis({ code: 404 })).toBe(false);
		expect(kuotaHabis(null)).toBe(false);
		expect(kuotaHabis(undefined)).toBe(false);
	});
});

describe("denganRetryKuota", () => {
	it("mengulang saat kuota habis lalu berhasil", async () => {
		const fn = vi
			.fn()
			.mockRejectedValueOnce(errKuota())
			.mockRejectedValueOnce(errKuota())
			.mockResolvedValue("data");
		const tidur = vi.fn(async () => {});

		await expect(denganRetryKuota(fn, { tidur })).resolves.toBe("data");
		expect(fn).toHaveBeenCalledTimes(3);
		expect(tidur).toHaveBeenCalledTimes(2);
	});

	it("menyerah setelah batas percobaan dan meneruskan error kuota terakhir", async () => {
		const fn = vi.fn().mockRejectedValue(errKuota());
		const tidur = vi.fn(async () => {});

		await expect(
			denganRetryKuota(fn, { tidur, percobaan: 3 }),
		).rejects.toMatchObject({ code: 429 });
		expect(fn).toHaveBeenCalledTimes(3);
		expect(tidur).toHaveBeenCalledTimes(2); // tidak tidur setelah percobaan terakhir
	});

	it("TIDAK mengulang error non-kuota — bug harus tetap terlihat", async () => {
		const fn = vi.fn().mockRejectedValue(errBiasa());
		const tidur = vi.fn(async () => {});

		await expect(denganRetryKuota(fn, { tidur })).rejects.toMatchObject({
			code: 400,
		});
		expect(fn).toHaveBeenCalledTimes(1);
		expect(tidur).not.toHaveBeenCalled();
	});

	it("jeda naik eksponensial supaya tidak menambah beban saat kuota habis", async () => {
		const fn = vi.fn().mockRejectedValue(errKuota());
		const jeda = vi.fn((n: number) => {
			void n;
			return 0;
		});
		await expect(
			denganRetryKuota(fn, { jeda, tidur: async () => {} }),
		).rejects.toBeTruthy();
		expect(jeda.mock.calls.map(([n]) => n)).toEqual([1, 2]);
	});
});
