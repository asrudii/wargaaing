import { afterEach, describe, expect, it, vi } from "vitest";
import {
	pesanAduanBaru,
	pesanPendaftarBaru,
	pesanSuratBaru,
} from "@/lib/services/dorong";
import { escapeCode, escapeMd, kirimTelegram } from "@/lib/services/telegram";

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe("escapeMd", () => {
	it("meloloskan karakter MarkdownV2 yang bikin 400", () => {
		expect(escapeMd("Pak_Budi (RT.03) *bold*")).toBe(
			"Pak\\_Budi \\(RT\\.03\\) \\*bold\\*",
		);
	});

	it("nama dengan tanda hubung tidak merusak pesan", () => {
		expect(escapeMd("Siti Nur-Aini")).toBe("Siti Nur\\-Aini");
	});
});

describe("escapeCode", () => {
	// Di dalam code span Telegram hanya mengenali ` dan \; escapeMd di sini
	// membuat backslash-nya tampil literal ke pengurus.
	it("membiarkan tanda hubung apa adanya", () => {
		expect(escapeCode("SRT-AB12CD")).toBe("SRT-AB12CD");
	});

	it("tetap meloloskan backtick dan backslash", () => {
		expect(escapeCode("a`b\\c")).toBe("a\\`b\\\\c");
	});
});

describe("kirimTelegram", () => {
	it("nonaktif kalau env belum diisi — tidak memanggil jaringan", async () => {
		vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
		vi.stubEnv("TELEGRAM_CHAT_ID", "");
		const f = vi.spyOn(globalThis, "fetch");
		expect(await kirimTelegram("hai")).toEqual({ status: "nonaktif" });
		expect(f).not.toHaveBeenCalled();
	});

	it("token ada tapi chat id kosong tetap nonaktif", async () => {
		vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
		vi.stubEnv("TELEGRAM_CHAT_ID", "");
		expect(await kirimTelegram("hai")).toEqual({ status: "nonaktif" });
	});

	it("kirim sukses → terkirim, pakai MarkdownV2", async () => {
		vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
		vi.stubEnv("TELEGRAM_CHAT_ID", "-100999");
		const f = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response("{}", { status: 200 }));

		expect(await kirimTelegram("hai", { apiBase: "https://t.test" })).toEqual({
			status: "terkirim",
		});
		const [url, init] = f.mock.calls[0];
		expect(String(url)).toBe("https://t.test/bot123:abc/sendMessage");
		const body = JSON.parse(String((init as RequestInit).body));
		expect(body.chat_id).toBe("-100999");
		expect(body.parse_mode).toBe("MarkdownV2");
	});

	it("HTTP error tidak melempar, membawa alasan", async () => {
		vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
		vi.stubEnv("TELEGRAM_CHAT_ID", "-100999");
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response("chat not found", { status: 400 }),
		);
		const out = await kirimTelegram("hai");
		expect(out.status).toBe("gagal");
		if (out.status === "gagal") expect(out.alasan).toContain("400");
	});

	it("jaringan mati tidak melempar", async () => {
		vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
		vi.stubEnv("TELEGRAM_CHAT_ID", "-100999");
		vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));
		expect((await kirimTelegram("hai")).status).toBe("gagal");
	});
});

describe("isi pesan", () => {
	it("surat baru menyebut jenis, pemohon, tiket, dan tautan antrean", () => {
		const t = pesanSuratBaru({
			jenis: "Surat Keterangan Domisili",
			nama: "Asep Rudi",
			tiket: "SRT-AB12CD",
		});
		expect(t).toContain("Surat Keterangan Domisili");
		expect(t).toContain("Asep Rudi");
		expect(t).toContain("SRT-AB12CD");
		expect(t).toContain("/surat/antrean");
	});

	// Aduan bisa menyangkut tetangga; grup Telegram sering lebih luas daripada
	// yang berhak membaca detailnya.
	it("aduan baru TIDAK membawa isi aduan atau no HP pelapor", () => {
		const t = pesanAduanBaru({
			kategori: "Keamanan",
			urgensi: "TINGGI",
			lokasi: "Blok C",
			tiket: "ADU-XY99",
		});
		expect(t).toContain("Keamanan");
		expect(t).toContain("Blok C");
		expect(t).toContain("ADU-XY99");
		expect(t).toContain("/aduan");
		expect(t).not.toMatch(/08\d{8,}/);
	});

	it("pendaftar baru mengingatkan cocokkan KK dulu", () => {
		const t = pesanPendaftarBaru({ nama: "Siti Aminah" });
		expect(t).toContain("Siti Aminah");
		expect(t).toContain("/pendaftar");
		expect(t.toLowerCase()).toContain("kk");
	});

	it("nama nakal tetap ter-escape di semua pesan", () => {
		const nakal = "Bu_Ani *RT.03*";
		expect(pesanSuratBaru({ jenis: "X", nama: nakal, tiket: "T" })).toContain(
			"Bu\\_Ani \\*RT\\.03\\*",
		);
		expect(pesanPendaftarBaru({ nama: nakal })).toContain(
			"Bu\\_Ani \\*RT\\.03\\*",
		);
	});
});
