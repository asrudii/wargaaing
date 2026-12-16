import { describe, expect, it, vi } from "vitest";

/**
 * Route publik harus membalas 422 untuk body rusak, BUKAN 500.
 * Bug live: POST /api/v1/publik/keluarga dengan body "bukan json", body kosong,
 * atau `null` mengembalikan 500 (Vercel FUNCTION_INVOCATION_FAILED) karena
 * `await req.json()` melempar dan `null` lolos parse lalu `raw._hp` meledak.
 *
 * Service-nya di-mock: yang diuji penanganan input, bukan Sheets.
 */
vi.mock("@/lib/services/keluarga", () => ({
	createKeluarga: vi.fn(async () => ({ id_keluarga: "KEL-TEST" })),
	DuplicateError: class DuplicateError extends Error {},
}));

// Rate limit in-memory: pakai IP berbeda per test biar tidak saling menabrak.
function req(body: string, ip: string) {
	return new Request("http://t.test/api/v1/publik/keluarga", {
		method: "POST",
		headers: { "content-type": "application/json", "x-forwarded-for": ip },
		body,
	});
}

describe("POST /api/v1/publik/keluarga — body rusak", () => {
	it("body bukan JSON → 422, bukan 500", async () => {
		const { POST } = await import("@/app/api/v1/publik/keluarga/route");
		const res = await POST(req("bukan json", "10.0.0.1"));
		expect(res.status).toBe(422);
	});

	it("body kosong → 422", async () => {
		const { POST } = await import("@/app/api/v1/publik/keluarga/route");
		const res = await POST(req("", "10.0.0.2"));
		expect(res.status).toBe(422);
	});

	it("body `null` → 422 (lolos JSON.parse, dulu bikin TypeError)", async () => {
		const { POST } = await import("@/app/api/v1/publik/keluarga/route");
		const res = await POST(req("null", "10.0.0.3"));
		expect(res.status).toBe(422);
	});

	it("array → 422 dari schema", async () => {
		const { POST } = await import("@/app/api/v1/publik/keluarga/route");
		const res = await POST(req("[]", "10.0.0.4"));
		expect(res.status).toBe(422);
	});

	it("honeypot terisi → 201 palsu, tanpa menyimpan", async () => {
		const { createKeluarga } = await import("@/lib/services/keluarga");
		const { POST } = await import("@/app/api/v1/publik/keluarga/route");
		const res = await POST(req(JSON.stringify({ _hp: "bot" }), "10.0.0.5"));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual({
			data: { id_keluarga: "" },
			error: null,
		});
		expect(createKeluarga).not.toHaveBeenCalled();
	});
});
