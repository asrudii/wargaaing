import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { jangkauanSah, pengurusEfektif } from "@/lib/auth/roles";
import { selCsv } from "@/lib/csv";
import { bacaFilterKas } from "@/lib/schemas/kas";
import { listKas, susunKas } from "@/lib/services/kas";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * GET /api/v1/kas/export — unduh buku kas sebagai CSV (PRD Kas & Iuran §8).
 *
 * Rentang yang diekspor = saringan yang sedang dipilih di `/kas`, lewat
 * parameter yang sama dengan GET `/kas` (`?bulan=`, `?dari=&sampai=`,
 * `?jenis=`, `?kategori=`) — jadi yang diunduh selalu sama dengan yang dilihat.
 *
 * Generate di server, di-stream sebagai response download; tidak ada berkas
 * yang disimpan (non-goal upload §9.4 masih berlaku).
 *
 * Kolom: `tanggal, jenis, kategori, nominal, keterangan` (§5.1 tab `kas`).
 * `dibuat_oleh` SENGAJA tidak ikut: yang diunduh adalah laporan uang, dan
 * kolom itu memindahkan jejak akun ke berkas yang bisa diteruskan ke grup
 * WhatsApp. Di mode "Semua RT" ditambah `rt` — tanpa itu baris dari RT
 * berbeda tak bisa dicocokkan dengan buku RT mana pun (alasan yang sama
 * dengan `untukRw` di services/kas.ts).
 *
 * Guard identik dengan GET `/kas`: pengurus aktif DAN cakupan RT terdefinisi.
 * Tanpa cek kedua, pengurus ber-id_rt kosong membaca SEMUA RT (kelas 00f6138).
 */

const KOLOM = [
	"tanggal",
	"jenis",
	"kategori",
	"nominal",
	"keterangan",
] as const;

/** Label periode untuk nama berkas — supaya orang tahu apa yang ia unduh. */
function labelPeriode(f: { bulan?: string; dari?: string; sampai?: string }) {
	if (f.bulan) return f.bulan;
	if (f.dari || f.sampai) return `${f.dari ?? "awal"}_${f.sampai ?? "kini"}`;
	return "semua";
}

export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHENTICATED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Hanya pengurus RT yang bisa mengunduh buku kas.",
				},
			},
			{ status: 403 },
		);
	}
	if (!jangkauanSah(session.user.role, session.user.idRt)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "RT_BELUM_DIPILIH",
					message: "Akunmu belum terhubung ke RT. Hubungi pengelola aplikasi.",
				},
			},
			{ status: 403 },
		);
	}

	const filter = bacaFilterKas(new URL(req.url).searchParams);
	const { rows } = await withViewTenant(
		req,
		() => listKas(filter),
		async () => {
			const rows = await aggregateFlat("kas", undefined, true);
			return susunKas(rows, filter);
		},
	);

	// `rt` ikut HANYA kalau barisnya memang membawa asal RT (mode "Semua RT").
	const adaRt = rows.some((r) => r._nama_rt !== undefined);
	const kolom = adaRt ? [...KOLOM, "rt"] : [...KOLOM];
	const isi = (r: Record<string, string>) =>
		adaRt
			? [...KOLOM.map((k) => r[k] ?? ""), r._nama_rt ?? ""]
			: KOLOM.map((k) => r[k] ?? "");

	const lines = [
		kolom.join(","),
		...rows.map((r) => isi(r).map(selCsv).join(",")),
	];
	// BOM supaya Excel membaca UTF-8 (nama & keterangan berbahasa Indonesia).
	const body = `\uFEFF${lines.join("\r\n")}`;

	return new NextResponse(body, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="kas-${labelPeriode(filter)}.csv"`,
		},
	});
}
