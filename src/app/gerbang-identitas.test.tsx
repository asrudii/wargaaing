import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pin gerbang "RT + nama wajib sebelum dashboard" (instruksi Udi 13 Sep 2026).
 *
 * Dua sisi yang diuji, dan keduanya penting:
 *  1. LAYOUT (app) memantulkan akun pending yang belum lengkap ke /lengkapi.
 *     Ini gerbang sebenarnya — 15 halaman di grup itu lewat sini semua.
 *  2. HALAMAN /lengkapi tidak boleh memantul balik saat datanya SUDAH lengkap,
 *     karena itu jalur tombol "Perbaiki data" di kartu status. Kalau ia menolak,
 *     tautannya jadi loop tak berujung antara dashboard dan /lengkapi.
 */

let sesi: { email: string } | null = null;
let baris: Record<string, unknown> | null = null;

vi.mock("@/lib/auth", () => ({
	auth: async () =>
		sesi ? { user: { ...sesi, role: "warga", status: "pending" } } : null,
}));

vi.mock("@/lib/sheets/users", () => ({
	getRawByEmail: async () => baris,
	// Gerbang identitas memakai versi FRESH (cache dilewati) sejak bug 20 Sep:
	// snapshot cache 60 s per instance serverless memantulkan warga yang baru
	// mengirim klaim kembali ke /lengkapi. Mock harus menyediakan nama yang
	// benar-benar dipakai layout, kalau tidak semua tes di berkas ini gagal
	// dengan "No getRawByEmailFresh export is defined on the mock".
	getRawByEmailFresh: async () => baris,
}));

vi.mock("@/lib/tenant/registry", () => ({
	findTenant: async () => null,
}));

vi.mock("next/navigation", () => ({
	redirect: vi.fn((url: string) => {
		// Next menghentikan render dengan melempar; tiru itu supaya kode setelah
		// redirect tidak ikut jalan (kalau tidak, test bisa lulus palsu).
		throw new Error(`REDIRECT:${url}`);
	}),
	usePathname: () => "/dashboard",
	useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const { redirect } = await import("next/navigation");
const { default: AppLayout } = await import("@/app/(app)/layout");
const { default: LengkapiPage } = await import("@/app/lengkapi/page");

const LENGKAP = {
	status: "pending",
	idRt: "01",
	namaKlaim: "Asep Rudi",
};

beforeEach(() => {
	vi.mocked(redirect).mockClear();
});

describe("layout (app): gerbang identitas", () => {
	it("pending tanpa RT -> dipantulkan ke /lengkapi", async () => {
		sesi = { email: "baru@x.test" };
		baris = { status: "pending", idRt: null, namaKlaim: "" };
		await expect(AppLayout({ children: null })).rejects.toThrow(
			"REDIRECT:/lengkapi",
		);
	});

	it("pending punya RT tapi nama kosong -> tetap dipantulkan", async () => {
		sesi = { email: "baru@x.test" };
		baris = { status: "pending", idRt: "01", namaKlaim: "  " };
		await expect(AppLayout({ children: null })).rejects.toThrow(
			"REDIRECT:/lengkapi",
		);
	});

	it("pending dengan RT + nama -> LANJUT, tidak dipantulkan", async () => {
		sesi = { email: "baru@x.test" };
		baris = LENGKAP;
		// Tidak melempar ke /lengkapi. Boleh melempar karena alasan lain
		// (AppShell butuh konteks), yang penting bukan gerbangnya.
		await AppLayout({ children: null }).catch((e: Error) => {
			expect(e.message).not.toBe("REDIRECT:/lengkapi");
		});
		expect(vi.mocked(redirect)).not.toHaveBeenCalledWith("/lengkapi");
	});

	it("tanpa sesi -> /masuk, bukan /lengkapi", async () => {
		sesi = null;
		baris = null;
		await expect(AppLayout({ children: null })).rejects.toThrow(
			"REDIRECT:/masuk",
		);
	});
});

describe("halaman /lengkapi", () => {
	it("pending belum lengkap -> halaman dirender (bukan redirect)", async () => {
		sesi = { email: "baru@x.test" };
		baris = { status: "pending", idRt: null, namaKlaim: "" };
		const out = await LengkapiPage();
		expect(out).toBeTruthy();
		expect(vi.mocked(redirect)).not.toHaveBeenCalled();
	});

	it("pending SUDAH lengkap -> tetap boleh (jalur Perbaiki data)", async () => {
		sesi = { email: "baru@x.test" };
		baris = LENGKAP;
		await LengkapiPage();
		// Ini yang mencegah loop: menolak di sini membuat tautan "Perbaiki data"
		// memutar balik ke dashboard, yang lalu memantul ke sini lagi.
		expect(vi.mocked(redirect)).not.toHaveBeenCalled();
	});

	it("sudah AKTIF -> dipantulkan ke /dashboard", async () => {
		sesi = { email: "warga@x.test" };
		baris = { status: "aktif", idRt: "01", namaKlaim: "Asep" };
		await expect(LengkapiPage()).rejects.toThrow("REDIRECT:/dashboard");
	});

	it("tanpa sesi -> /masuk", async () => {
		sesi = null;
		baris = null;
		await expect(LengkapiPage()).rejects.toThrow("REDIRECT:/masuk");
	});
});
