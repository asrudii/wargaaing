import { readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Standar keadaan (memuat / kosong / galat) di SELURUH aplikasi.
 *
 * Udi 20 Sep: "empty state harus konsisten di semua page. error juga sama.
 * jangan beda-beda. semua harus component base di project ini."
 *
 * Test ini menjaga standar itu supaya tidak diam-diam rusak lagi: satu halaman
 * yang menulis blok keadaan sendiri sudah cukup membuat tampilannya beda dari
 * yang lain. Ia membaca SUMBER, bukan merender — repo ini tidak punya
 * @testing-library, jadi test render tidak bisa dijalankan di mana pun.
 */

const KOMPONEN_BERSAMA = "src/components/shared/state.tsx";

/** Primitive shadcn: `border-destructive` di sana VARIAN komponen (keadaan
 *  invalid input), bukan keadaan halaman. Bukan pelanggaran. */
const PRIMITIF = /^src\/components\/ui\//;

function berkasTsx(dir: string): string[] {
	const out: string[] = [];
	for (const nama of readdirSync(dir)) {
		const p = posix.join(dir, nama);
		if (statSync(p).isDirectory()) out.push(...berkasTsx(p));
		else if (nama.endsWith(".tsx")) out.push(p);
	}
	return out;
}

/** Buang komentar supaya contoh kode di dalamnya tidak ikut terhitung. */
function tanpaKomentar(s: string): string {
	return s
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/^[ \t]*\/\/.*$/gm, "")
		.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
}

/** Semua nilai className di sebuah sumber. */
function daftarKelas(src: string): string[] {
	return [
		...tanpaKomentar(src).matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g),
	].map((m) => m[1] ?? m[2] ?? "");
}

/** Kotak galat tulis-tangan: border-destructive SEKALIGUS padding. Ini yang
 *  memisahkannya dari varian input (`invalid && "border-destructive"`). */
function punyaKotakGalat(src: string): boolean {
	return daftarKelas(src).some(
		(c) => c.includes("border-destructive") && /\bp[xytrbl]?-\d/.test(c),
	);
}

/** Blok kosong tulis-tangan: border-dashed, kecuali untuk kartu "tercoret"
 *  (penanda baris koreksi kas — itu bukan keadaan kosong). */
function punyaBlokKosong(src: string): boolean {
	const s = tanpaKomentar(src);
	if (!daftarKelas(s).some((c) => c.includes("border-dashed"))) return false;
	return !/tercoret[\s\S]{0,200}border-dashed/.test(s);
}

/**
 * Galat SEBARIS yang ditulis tangan: `bg-destructive/10`.
 *
 * Inilah yang lolos dari pemeriksaan sebelumnya — Udi 21 Sep: "erte, masih
 * belum sama empty state nya? tiap page masih beda". Pemeriksaan lama hanya
 * mencari `border-destructive`, jadi lima kotak galat form yang memakai
 * `bg-destructive/10` (dua `rounded-md`, tiga `rounded-lg`) tak pernah
 * tertangkap: tiga gaya berbeda untuk maksud yang sama.
 *
 * `bg-destructive` TANPA `/` di komponen ui/ itu tombol variant destructive,
 * bukan keadaan galat — karena itu PRIMITIF tetap dikecualikan.
 */
function punyaGalatSebaris(src: string): boolean {
	return daftarKelas(src).some((c) =>
		// `hover:bg-destructive/10` itu keadaan hover tombol ikon hapus,
		// bukan kotak galat. Yang dicari: latar merah TANPA varian hover.
		/(^|\s)bg-destructive\//.test(c),
	);
}

/**
 * `<Kosong>` tanpa `ikon`. Kelas pelanggaran KEENAM — dan yang paling halus.
 *
 * `ikon` di `Kosong` itu OPSIONAL, jadi ketidakhadirannya nol jejak CSS: tak ada
 * kelas, tak ada teks, tak ada tag. Semua penjaga sebelumnya buta. Akibatnya
 * gerbang izin "Hanya pengurus…" tampil tanpa ikon, sedangkan daftar di halaman
 * yang sama pakai ikon — Udi melihatnya sebagai "beda gaya".
 *
 * Cara kerja: temukan setiap elemen `<Kosong` dan periksa sampai `/>` apakah ada
 * `ikon=`. Dipotong pada `/>` supaya atribut elemen SEBELUMNYA tak dihitung.
 */
function punyaKosongTanpaIkon(src: string): boolean {
	const baris = tanpaKomentar(src).split("\n");
	for (let i = 0; i < baris.length; i++) {
		if (!/^\s*<Kosong\b/.test(baris[i])) continue;
		const blok: string[] = [];
		for (let j = i; j < Math.min(i + 40, baris.length); j++) {
			blok.push(baris[j]);
			if (baris[j].includes("/>")) break;
		}
		if (!blok.some((b) => b.includes("ikon="))) return true;
	}
	return false;
}

/**
 * Kotak galat tulis-tangan bergaya MERAH mentah (`bg-red-50`, `bg-red-500/10`)
 * dengan padding blok — keluarga ejaan KELIMA.
 *
 * Dikecualikan yang disengaja:
 *   - badge/chip/ikon: `rounded-full`, `min-w-`, `size-`
 *   - blok hasil uji berpasangan (hijau/merah dalam satu `cn()`): itu bukan
 *     keadaan galat, melainkan hasil diagnostik dengan dua cabang
 */
function punyaKotakGalatMerah(src: string): boolean {
	const s = tanpaKomentar(src);
	return daftarKelas(s).some((c) => {
		if (!/(^|\s)bg-red-(50|500\/)/.test(c)) return false;
		if (!/(^|\s)p[xytrbl]?-\d/.test(c)) return false;
		if (/\b(rounded-full|min-w-|size-)\b/.test(c)) return false;
		return !/bg-(green|emerald)-/.test(c);
	});
}

/**
 * Blok peringatan tulis-tangan: satu `className` yang memuat latar amber
 * SEKALIGUS padding blok.
 *
 * Diperiksa per STRING className, bukan per token kelas: `bg-amber-500/10` dan
 * `p-3` selalu jadi token terpisah, jadi pencocokan per token tak akan pernah
 * cocok.
 *
 * Ini keluarga keadaan KEEMPAT yang lolos dari dua penjaga sebelumnya — delapan
 * blok ditulis sendiri dengan enam ejaan berbeda (`bg-amber-500/10` vs
 * `bg-amber-50`, `rounded-md` vs `rounded-lg`, `border-amber-200` vs `-300` vs
 * `-500/40`).
 *
 * Pengecualian yang disengaja:
 *   - `bg-amber-500` telanjang  -> badge penghitung (pekat, teks putih)
 *   - `bg-amber-100`            -> badge status
 *   - tanpa padding blok        -> chip/ikon kecil
 */
function punyaPeringatanMentah(src: string): boolean {
	const s = tanpaKomentar(src);
	return daftarKelas(s).some((c) => {
		const latarAmber =
			/(^|\s)bg-amber-500\//.test(c) || /(^|\s)bg-amber-50(\s|$)/.test(c);
		if (!latarAmber) return false;
		return /(^|\s)p[xy]?-\d/.test(c);
	});
}

/**
 * Loader tulis-tangan di luar tombol: `animate-spin` di dalam <div> pembungkus.
 *
 * Spinner DI DALAM tombol (`{pending ? <Loader2 .../> : null}`) itu wajar dan
 * sengaja dibiarkan — yang diseragamkan adalah keadaan "sedang memuat" yang
 * menggantikan seluruh daftar.
 */
function punyaLoaderMentah(src: string): boolean {
	const s = tanpaKomentar(src);
	return /<div[^>]*>\s*\{?\s*<Loader2[^>]*animate-spin/.test(s);
}

/**
 * Keadaan kosong / ditolak yang ditulis sebagai TEKS MENTAH di dalam `<p>`
 * bergaya redup, tanpa komponen bersama.
 *
 * Inilah kelas pelanggaran KETIGA — dan yang paling lama lolos. Dua penjaga
 * sebelumnya mencari kelas CSS (`border-destructive`, `border-dashed`,
 * `bg-destructive/`), jadi enam gerbang izin "Hanya pengurus…" yang cuma
 * `<p className="text-muted-foreground text-sm">` tak pernah tertangkap.
 * Udi 21 Sep: "semua masi beda empty state nya. belum ada warga style nya beda
 * beda."
 *
 * Cara kerjanya: ambil setiap `<p>` bergaya redup, lalu periksa teksnya.
 * Bukan grep kata di seluruh berkas — itu akan menangkap pesan `setErr(...)`,
 * argumen `renderList(..., "…")` yang toh dirender `<Kosong>`, dan prosa
 * panduan. Yang dicari: teks keadaan yang benar-benar jadi isi elemen.
 */
function punyaTeksKosongMentah(src: string): boolean {
	const s = tanpaKomentar(src);
	const baris = s.split("\n");
	for (let i = 0; i < baris.length; i++) {
		const b = baris[i];
		if (!/<p\b[^>]*className=[^>]*text-muted-foreground/.test(b)) continue;
		// Teks elemen: sampai penutup </p> (paling jauh 6 baris)
		const isi = baris
			.slice(i, i + 6)
			.join(" ")
			.split("</p>")[0];
		if (KATA_KOSONG.test(isi)) return true;
	}
	return false;
}

/** Frasa bernada "tidak ada / belum ada / bukan untukmu". */
const KATA_KOSONG =
	/Belum ada|belum ada|Tidak ada|tidak ada|Hanya pengurus|Hanya ketua|Antrean bersih/;

const BERKAS = berkasTsx("src").filter(
	(f) => f !== KOMPONEN_BERSAMA && !f.includes(".test.") && !PRIMITIF.test(f),
);

describe("komponen keadaan bersama", () => {
	it("state.tsx menyediakan Memuat, Kosong, dan Galat", () => {
		const s = readFileSync(KOMPONEN_BERSAMA, "utf8");
		for (const nama of ["Memuat", "Kosong", "Galat"]) {
			expect(s, `${nama} hilang dari state.tsx`).toContain(
				`export function ${nama}`,
			);
		}
	});

	it("galat pakai role=alert, kosong TIDAK", () => {
		// Komentar dibuang dulu: dokumentasi GalatForm menyebut `role="alert"`
		// dan letaknya persis setelah badan Kosong, jadi tanpa ini test membaca
		// komentar sebagai kode.
		const s = tanpaKomentar(readFileSync(KOMPONEN_BERSAMA, "utf8"));
		const galat = s.slice(s.indexOf("export function Galat("));
		const kosong = s.slice(
			s.indexOf("export function Kosong("),
			s.indexOf("export function GalatForm("),
		);
		expect(galat).toContain('role="alert"');
		expect(kosong).not.toContain('role="alert"');
	});

	it("memuat pakai role=status (diumumkan, bukan sekadar spinner)", () => {
		const s = readFileSync(KOMPONEN_BERSAMA, "utf8");
		const memuat = s.slice(
			s.indexOf("export function Memuat"),
			s.indexOf("export function Kosong"),
		);
		expect(memuat).toContain('role="status"');
	});
});

describe("tidak ada halaman yang menulis blok keadaan sendiri", () => {
	it("tidak ada kotak galat yang ditulis tangan", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaKotakGalat(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Galat> dari shared/state, bukan blok sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada blok kosong bergaris putus-putus yang ditulis tangan", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaBlokKosong(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Kosong> dari shared/state, bukan blok sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada galat sebaris yang ditulis tangan (bg-destructive/10)", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaGalatSebaris(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <GalatForm> dari shared/state, bukan blok sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("setiap <Kosong> punya ikon", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaKosongTanpaIkon(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`tambahkan ikon={...} pada <Kosong> supaya seragam dengan daftar lain:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada kotak galat merah mentah yang ditulis tangan", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaKotakGalatMerah(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Galat> dari @/components/shared/state, bukan kotak merah sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada blok peringatan amber yang ditulis tangan", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaPeringatanMentah(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Peringatan> dari @/components/shared/state, bukan blok amber sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada loader tulis-tangan di luar tombol", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaLoaderMentah(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Memuat> dari @/components/shared/state, bukan spinner di <div> sendiri:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada teks kosong/ditolak yang ditulis mentah di dalam <p>", () => {
		const pelanggar = BERKAS.filter((f) =>
			punyaTeksKosongMentah(readFileSync(f, "utf8")),
		);
		expect(
			pelanggar,
			`pakai <Kosong> dari shared/state, bukan teks mentah:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("state.tsx menyediakan GalatForm untuk galat di dalam form", () => {
		const s = readFileSync(KOMPONEN_BERSAMA, "utf8");
		expect(s).toContain("export function GalatForm");
	});

	it("tidak ada spinner pengganti-seluruh-daftar di luar komponen bersama", () => {
		// Spinner DI DALAM tombol (sedang mengirim) itu sah. Yang dilarang:
		// spinner sebagai ganti seluruh daftar/halaman.
		const pelanggar = BERKAS.filter((f) =>
			/animate-spin"\/>\s*Memuat/.test(tanpaKomentar(readFileSync(f, "utf8"))),
		);
		expect(
			pelanggar,
			`pakai <Memuat> dari shared/state:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("tidak ada komponen EmptyState/KasEmpty/SuratEmpty/AduanEmpty lagi", () => {
		const pelanggar = BERKAS.filter((f) =>
			/\b(EmptyState|KasEmpty|SuratEmpty|AduanEmpty)\b/.test(
				tanpaKomentar(readFileSync(f, "utf8")),
			),
		);
		expect(
			pelanggar,
			`satu-satunya keadaan kosong adalah <Kosong>:\n${pelanggar.join("\n")}`,
		).toEqual([]);
	});

	it("berkas empty-state.tsx lama sudah dihapus", () => {
		expect(() => statSync("src/components/shared/empty-state.tsx")).toThrow();
	});
});

describe("gerbang identitas membaca FRESH (anti-loop /lengkapi)", () => {
	it("layout (app) memakai pembacaan fresh, bukan snapshot cache", () => {
		const s = readFileSync("src/app/(app)/layout.tsx", "utf8");
		expect(s).toContain("getRawByEmailFresh");
		// Snapshot cache 60 s hidup per instance serverless — memakainya di
		// gerbang memantulkan warga yang SUDAH berhasil kembali ke /lengkapi.
		const impor = s.match(/import \{([^}]*)\} from "@\/lib\/sheets\/users"/);
		expect(impor?.[1] ?? "").not.toMatch(/(?<!Fresh)\bgetRawByEmail\b/);
	});

	it("users.ts menyediakan pembacaan fresh", () => {
		const s = readFileSync("src/lib/sheets/users.ts", "utf8");
		expect(s).toContain("export async function getRawByEmailFresh");
		expect(s).toContain("listUsersFresh()");
	});
});
