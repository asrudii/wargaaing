import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Bug label 12 Sep: superadmin tanpa id_rt tetap. Hero membaca session
 * (idRt null) lalu jatuh ke env build-time, jadi selalu "RT 02 / RW 03" —
 * walau switcher sudah diset ke RT 01.
 */
const bawaan = {
	rt: "02",
	rw: "03",
	kelurahan_desa: "Cikalong",
	kecamatan: "Cikalong Wetan",
	kabupaten_kota: "Bandung Barat",
	provinsi: "Jawa Barat",
};

const registry = [
	{
		idRt: "01",
		namaRt: "RT 01",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT01",
	},
	{
		idRt: "02",
		namaRt: "RT 02",
		rw: "03",
		kelurahan: "Cikalong",
		spreadsheetId: "SHEET_RT02",
	},
];

vi.mock("@/lib/tenant/registry", async () => {
	const actual = await vi.importActual<typeof import("@/lib/tenant/registry")>(
		"@/lib/tenant/registry",
	);
	return {
		...actual,
		findTenant: async (id: string) =>
			registry.find((t) => t.idRt === id.toLowerCase()) ?? null,
	};
});

// Cookie selected_rt = sumber RT aktif superadmin (sama dengan activeTenant()).
let cookieRt = "_all";
vi.mock("next/headers", () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === "selected_rt" && cookieRt
				? { name, value: cookieRt }
				: undefined,
	}),
}));

const { labelWilayah } = await import("@/lib/tenant/wilayah");
const { wilayahSesi } = await import("@/lib/tenant/wilayah-sesi");

const superadmin = { idRt: null, role: "superadmin" };

describe("wilayahSesi — superadmin tanpa RT tetap", () => {
	beforeEach(() => {
		cookieRt = "_all";
	});

	it("cookie kosong -> Semua RT, tanpa nomor RT env", async () => {
		const w = await wilayahSesi(superadmin, bawaan);
		expect(labelWilayah(w)).toBe("Semua RT");
		expect(w.rt).toBe("");
	});

	it("cookie RT 01 -> label RT 01, BUKAN RT 02 dari env", async () => {
		cookieRt = "01";
		const w = await wilayahSesi(superadmin, bawaan);
		expect(labelWilayah(w)).toBe("RT 01 / RW 03");
		expect(w.nama).toBe("RT 01");
	});

	it("cookie RT 02 -> label RT 02", async () => {
		cookieRt = "02";
		expect(labelWilayah(await wilayahSesi(superadmin, bawaan))).toBe(
			"RT 02 / RW 03",
		);
	});

	it("cookie menunjuk RT tak ada di registry -> jatuh ke env, tidak crash", async () => {
		cookieRt = "99";
		const w = await wilayahSesi(superadmin, bawaan);
		expect(w.rt).toBe("99");
		expect(w.nama).toBe("RT 99");
	});

	// Sesi null tak pernah sampai halaman ini — layout (app) sudah redirect.
	// Kalau toh sampai, RT tak diketahui = mode satu RT, jadi bawaan env.
	it("tanpa sesi = RT tak diketahui, jatuh ke bawaan env", async () => {
		expect(labelWilayah(await wilayahSesi(null, bawaan))).toBe("RT 02 / RW 03");
	});
});

describe("wilayahSesi — akun ber-RT tetap tidak bisa dibelokkan cookie", () => {
	beforeEach(() => {
		cookieRt = "_all";
	});

	it("akun RT 01 tetap RT 01 walau cookie bilang RT 02", async () => {
		cookieRt = "02";
		const w = await wilayahSesi({ idRt: "01", role: "ketua" }, bawaan);
		expect(labelWilayah(w)).toBe("RT 01 / RW 03");
	});

	it("akun RT 01 tetap RT 01 saat cookie _all", async () => {
		const w = await wilayahSesi({ idRt: "01", role: "warga" }, bawaan);
		expect(labelWilayah(w)).toBe("RT 01 / RW 03");
	});
});

describe("wilayahSesi — pengurus RW (§9 no.13)", () => {
	beforeEach(() => {
		cookieRt = "_all";
	});

	const rw = { idRt: null, role: "rw" };

	it('labelnya BUKAN "Semua RT" — itu label pengelola aplikasi', async () => {
		// Akun RW yang membaca "Semua RT" akan mengira mengawasi semua RW,
		// padahal cakupannya satu wilayah. Label yang salah = kewenangan yang
		// salah dipahami.
		const w = await wilayahSesi(rw, bawaan);
		expect(labelWilayah(w)).not.toBe("Semua RT");
		expect(labelWilayah(w)).toBe("RW 03");
	});

	it("tidak membocorkan nomor RT env (bug label superadmin, terulang)", async () => {
		// bawaan.rt = "02". Kalau RW jatuh ke env build-time, hero berbunyi
		// "RT 02 / RW 03" dan menyiratkan dia pengurus RT 02.
		const w = await wilayahSesi(rw, bawaan);
		expect(w.rt).toBe("");
	});

	it("cookie selected_rt tidak membelokkan RW (switcher itu milik superadmin)", async () => {
		cookieRt = "01";
		const w = await wilayahSesi(rw, bawaan);
		expect(labelWilayah(w)).toBe("RW 03");
	});

	it("env rw kosong → label jujur, bukan jatuh ke 'Semua RT'", async () => {
		const w = await wilayahSesi(rw, { ...bawaan, rw: "" });
		expect(labelWilayah(w)).toBe("Wilayah RW belum ditetapkan");
	});
});

describe("wilayahSesi — akun rw yang terlanjur ber-id_rt (produksi 26 Sep)", () => {
	// Akun `rw` di produksi dibuat SEBELUM guard `peran-tanpa-rt` (PR #13) ada,
	// jadi ia punya `id_rt="01"` sekaligus `role="rw"`. Setiap test RW yang lama
	// memakai `idRt: null`, jadi bentuk yang justru terjadi di produksi tidak
	// pernah diuji — dan akun itu jatuh ke jalur per-RT, diperlakukan seperti
	// pengurus RT 01. Gejalanya: halaman gagal render → "Memuat…" tanpa henti,
	// dan warga tak bisa masuk sama sekali.
	//
	// Peran yang menentukan, bukan ada-tidaknya id_rt.
	beforeEach(() => {
		cookieRt = "_all";
	});

	const rwBerRt = { idRt: "01", role: "rw" };

	it("tetap org-wide walau id_rt-nya terisi", async () => {
		const w = await wilayahSesi(rwBerRt, bawaan);
		expect(labelWilayah(w)).toBe("RW 03");
	});

	it("tidak membocorkan nomor RT — walau id_rt-nya '01'", async () => {
		// Kalau ia jatuh ke jalur per-RT, hero berbunyi "RT 01 / RW 03" dan
		// mengunci akun RW ke satu RT. Itu tepat bug yang sedang diperbaiki.
		const w = await wilayahSesi(rwBerRt, bawaan);
		expect(w.rt).toBe("");
	});

	it("labelnya BUKAN 'Semua RT' — itu label pengelola aplikasi", async () => {
		const w = await wilayahSesi(rwBerRt, bawaan);
		expect(labelWilayah(w)).not.toBe("Semua RT");
	});

	it("cookie selected_rt tidak membelokkan rw ber-id_rt", async () => {
		cookieRt = "02";
		const w = await wilayahSesi(rwBerRt, bawaan);
		expect(labelWilayah(w)).toBe("RW 03");
	});

	it("peran yang menentukan: rw+id_rt ≡ rw tanpa id_rt", async () => {
		// Satu-satunya hal yang boleh membedakan keduanya adalah id_rt yang
		// tak seharusnya ada. Wilayahnya WAJIB identik.
		const a = await wilayahSesi({ idRt: "01", role: "rw" }, bawaan);
		const b = await wilayahSesi({ idRt: null, role: "rw" }, bawaan);
		expect(labelWilayah(a)).toBe(labelWilayah(b));
	});
});
