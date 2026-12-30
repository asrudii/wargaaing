import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Kontrak: kata sandi disimpan sebagai hash scrypt, dan akun Google (tanpa hash)
 * TIDAK bisa dimasuki kata sandi apa pun.
 *
 * Dua hal ini yang paling gampang rusak diam-diam: menyimpan kata sandi mentah
 * tidak membuat apa pun gagal di layar, dan meloloskan akun tanpa hash membuat
 * setiap akun Google bisa dibuka dengan sandi kosong.
 */

const sheet: Record<string, string>[] = [];

vi.mock("@/lib/cache", () => ({
	cached: vi.fn(async (_k: string, load: () => Promise<unknown>) => load()),
	invalidate: vi.fn(),
}));

vi.mock("@/lib/tenant/registry", () => ({
	runWithRegistry: (fn: () => unknown) => fn(),
}));

vi.mock("@/lib/sheets/repo", () => ({
	getAll: vi.fn(async () => sheet.map((r) => ({ ...r }))),
	findBy: vi.fn(
		async (_t: string, col: string, val: string) =>
			sheet.find((r) => r[col] === val) ?? null,
	),
	append: vi.fn(async (_t: string, rec: Record<string, string>) => {
		sheet.push({ ...rec });
	}),
	updateBy: vi.fn(
		async (
			_t: string,
			col: string,
			val: string,
			patch: Record<string, string>,
		) => {
			const i = sheet.findIndex((r) => r[col] === val);
			if (i === -1) throw new Error("not found");
			sheet[i] = { ...sheet[i], ...patch };
			return sheet[i];
		},
	),
	pastikanKolom: vi.fn(async () => undefined),
}));

const { hashPassword, verifyPassword } = await import("@/lib/auth/password");
const { getAll } = await import("@/lib/sheets/repo");
const {
	cariAkunLengkapUntukMasuk,
	daftarAkunLokal,
	cariAkunUntukMasuk,
	getKataSandiHash,
	usernameDipakai,
	UsernameDipakaiError,
} = await import("@/lib/sheets/users");

beforeEach(() => {
	sheet.length = 0;
});

describe("daftarAkunLokal", () => {
	it("menyimpan hash, bukan kata sandi mentah", async () => {
		const hash = hashPassword("Rahasia123");
		await daftarAkunLokal({
			nama: "Budi Santoso",
			username: "budi",
			email: "Budi@Example.COM",
			kataSandiHash: hash,
		});

		expect(sheet).toHaveLength(1);
		expect(sheet[0].kata_sandi_hash).toBe(hash);
		expect(sheet[0].kata_sandi_hash).not.toContain("Rahasia123");
		// Email + username dinormalkan ke huruf kecil supaya `Budi` dan `budi`
		// tidak jadi dua akun berbeda.
		expect(sheet[0].email).toBe("budi@example.com");
		expect(sheet[0].username).toBe("budi");
		// Akun baru SELALU pending: yang berubah hanya cara membuktikan
		// identitas, bukan hak aksesnya.
		expect(sheet[0].status).toBe("pending");
		expect(sheet[0].role).toBe("warga");
	});

	it("menolak username yang sudah dipakai akun lain", async () => {
		await daftarAkunLokal({
			nama: "Budi",
			username: "budi",
			email: "budi@example.com",
			kataSandiHash: hashPassword("Rahasia123"),
		});
		await expect(
			daftarAkunLokal({
				nama: "Budiman",
				username: "BUDI",
				email: "lain@example.com",
				kataSandiHash: hashPassword("Rahasia456"),
			}),
		).rejects.toBeInstanceOf(UsernameDipakaiError);
		expect(sheet).toHaveLength(1);
	});

	it("memberi kata sandi ke baris yang sudah ada tanpa menurunkan status", async () => {
		sheet.push({
			email: "warga@example.com",
			nama: "Warga Lama",
			role: "warga",
			status: "aktif",
			is_aktif: "TRUE",
			username: "",
			kata_sandi_hash: "",
		});

		const hash = hashPassword("Rahasia123");
		await daftarAkunLokal({
			nama: "Nama Dari Form",
			username: "wargalama",
			email: "warga@example.com",
			kataSandiHash: hash,
		});

		expect(sheet).toHaveLength(1);
		expect(sheet[0].kata_sandi_hash).toBe(hash);
		expect(sheet[0].username).toBe("wargalama");
		// Akun yang sudah disetujui TIDAK boleh mundur jadi pending.
		expect(sheet[0].status).toBe("aktif");
		// Nama dari Google/profil tidak ditimpa ketikan form.
		expect(sheet[0].nama).toBe("Warga Lama");
	});
});

describe("cariAkunUntukMasuk", () => {
	beforeEach(async () => {
		await daftarAkunLokal({
			nama: "Budi",
			username: "budi",
			email: "budi@example.com",
			kataSandiHash: hashPassword("Rahasia123"),
		});
	});

	it("menemukan lewat username maupun email, tanpa peduli besar-kecil", async () => {
		expect((await cariAkunUntukMasuk("budi"))?.email).toBe("budi@example.com");
		expect((await cariAkunUntukMasuk("BUDI"))?.email).toBe("budi@example.com");
		expect((await cariAkunUntukMasuk("budi@example.com"))?.email).toBe(
			"budi@example.com",
		);
	});

	it("null untuk identitas tak dikenal dan string kosong", async () => {
		expect(await cariAkunUntukMasuk("tidakada")).toBeNull();
		expect(await cariAkunUntukMasuk("   ")).toBeNull();
	});
});

describe("akun Google tanpa kata sandi", () => {
	it("getKataSandiHash kosong -> jalur login menolak", async () => {
		sheet.push({
			email: "google@example.com",
			nama: "Akun Google",
			role: "warga",
			status: "pending",
			username: "",
			kata_sandi_hash: "",
		});
		// Inilah yang dibaca authorize(): hash kosong = TIDAK BOLEH lolos,
		// kalau tidak setiap akun Google bisa dibuka sandi apa pun.
		expect(await getKataSandiHash("google@example.com")).toBe("");
	});

	it("hash tersimpan benar-benar bisa diverifikasi", async () => {
		await daftarAkunLokal({
			nama: "Budi",
			username: "budi",
			email: "budi@example.com",
			kataSandiHash: hashPassword("Rahasia123"),
		});
		const hash = await getKataSandiHash("budi@example.com");
		expect(verifyPassword("Rahasia123", hash)).toBe(true);
		expect(verifyPassword("salah", hash)).toBe(false);
	});
});

describe("cariAkunLengkapUntukMasuk", () => {
	beforeEach(async () => {
		await daftarAkunLokal({
			nama: "Budi",
			username: "budi",
			email: "budi@example.com",
			kataSandiHash: hashPassword("Rahasia123"),
		});
		vi.mocked(getAll).mockClear();
	});

	it("mengembalikan baris + hash dalam SATU pembacaan sheet", async () => {
		// Kuota Sheets 60 baca/menit untuk SELURUH aplikasi. Dulu authorize()
		// memakai cariAkunUntukMasuk() + getKataSandiHash() = DUA pembacaan;
		// begitu kuota habis, login gagal dan UI bilang "sandi salah" walau
		// sandinya benar (bug 20 Sep). Kontrak: satu pembacaan, bukan dua.
		const hasil = await cariAkunLengkapUntukMasuk("budi");
		expect(hasil?.user.email).toBe("budi@example.com");
		expect(hasil?.kataSandiHash).not.toBe("");
		expect(verifyPassword("Rahasia123", hasil?.kataSandiHash ?? "")).toBe(true);
		expect(vi.mocked(getAll).mock.calls.length).toBe(1);
	});

	it("menemukan lewat email juga, dan null kalau tak ada", async () => {
		expect(
			(await cariAkunLengkapUntukMasuk("BUDI@EXAMPLE.COM"))?.user.email,
		).toBe("budi@example.com");
		expect(await cariAkunLengkapUntukMasuk("tidakada")).toBeNull();
		expect(await cariAkunLengkapUntukMasuk("   ")).toBeNull();
	});

	it("hash kosong (akun Google) tetap terlihat sebagai hash kosong", async () => {
		sheet.push({
			email: "google@example.com",
			nama: "Akun Google",
			role: "warga",
			status: "pending",
			username: "",
			kata_sandi_hash: "",
		});
		const hasil = await cariAkunLengkapUntukMasuk("google@example.com");
		expect(hasil?.kataSandiHash).toBe("");
	});
});

describe("usernameDipakai", () => {
	it("mengabaikan akun sendiri saat memeriksa", async () => {
		await daftarAkunLokal({
			nama: "Budi",
			username: "budi",
			email: "budi@example.com",
			kataSandiHash: hashPassword("Rahasia123"),
		});
		expect(await usernameDipakai("budi")).toBe(true);
		expect(await usernameDipakai("budi", "budi@example.com")).toBe(false);
		expect(await usernameDipakai("")).toBe(false);
	});
});
