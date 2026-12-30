import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ALL_SLUG, RW_SLUG } from "@/lib/tenant/active";
import { findTenant, listTenants } from "@/lib/tenant/registry";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

/**
 * GET /api/v1/tenant/selected
 * Kembalikan RT yang sedang dipilih + daftar RT yang boleh dipilih.
 *
 * - Warga/ketua → locked (idRt tetap dari akun).
 * - Superadmin pengelola → selected `_all` atau `01`/`02`.
 * - Pengurus RW → selected `_rw` (seluruh wilayahnya) atau RT di wilayahnya.
 *   Daftarnya SENGAJA disaring ke wilayah rw: endpoint ini yang mengisi
 *   dropdown switcher, jadi membocorkan seluruh registry di sini sama dengan
 *   memberi tahu rw daftar RT di RW lain — walau datanya tetap tersaring.
 */
export async function GET() {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json({ error: "Tidak masuk." }, { status: 401 });
	}
	const daftar = await listTenants();
	const idRt = session.user.idRt ?? null;

	// Pengurus RW DIDAHULUKAN — ia punya `idRt` (RT asalnya) tapi BUKAN terkunci
	// ke sana: ia pengawas wilayah. Dulu cabang `if (idRt)` di bawah menangkapnya
	// lebih dulu dan mengembalikan `locked: true` + daftar SELURUH RT, sehingga
	// switcher-nya mati (tak bisa filter per RT) sekaligus membocorkan daftar RT
	// di RW lain. Ini keluhan pemilik produk: "rw masih belum bisa filter per rt".
	if (session.user.role === "rw") {
		const wilayah = rwAkunSesi(session.user);
		const milik = wilayah ? daftar.filter((x) => x.rw.trim() === wilayah) : [];
		const { cookies } = await import("next/headers");
		const sel = (await cookies()).get("selected_rt")?.value?.trim() ?? "";
		// Slug apa pun di luar wilayah diabaikan → jatuh ke "seluruh wilayah".
		const sah = milik.some((x) => x.idRt === sel);
		return NextResponse.json({
			data: {
				selected: sah
					? {
							id_rt: sel,
							nama_rt: milik.find((x) => x.idRt === sel)?.namaRt ?? sel,
							rw: wilayah,
						}
					: { id_rt: RW_SLUG, nama_rt: "Semua RT wilayah", rw: wilayah },
				selectedRaw: sah ? sel : RW_SLUG,
				rt: [
					{ id_rt: RW_SLUG, nama_rt: "Semua RT wilayah", rw: wilayah },
					...milik.map((x) => ({ id_rt: x.idRt, nama_rt: x.namaRt, rw: x.rw })),
				],
				locked: false,
			},
			error: null,
		});
	}

	// Warga/ketua/sekretaris → RT tetap dari akun
	if (idRt) {
		const t = await findTenant(idRt);
		return NextResponse.json({
			data: {
				selected: t ? { id_rt: t.idRt, nama_rt: t.namaRt, rw: t.rw } : null,
				selectedRaw: idRt,
				rt: [
					{
						id_rt: t?.idRt ?? idRt,
						nama_rt: t?.namaRt ?? idRt,
						rw: t?.rw ?? "",
					},
				],
				locked: true,
			},
			error: null,
		});
	}

	// Superadmin pengelola → baca cookie
	const { cookies } = await import("next/headers");
	const sel = (await cookies()).get("selected_rt")?.value?.trim() ?? "";

	// Kalau "_all" atau kosong → "Semua RT"
	if (!sel || sel === ALL_SLUG) {
		return NextResponse.json({
			data: {
				selected: { id_rt: ALL_SLUG, nama_rt: "Semua RT", rw: "" },
				selectedRaw: ALL_SLUG,
				rt: [
					{ id_rt: ALL_SLUG, nama_rt: "Semua RT", rw: "" },
					...daftar.map((x) => ({
						id_rt: x.idRt,
						nama_rt: x.namaRt,
						rw: x.rw,
					})),
				],
				locked: false,
			},
			error: null,
		});
	}

	const found = sel ? await findTenant(sel) : null;

	return NextResponse.json({
		data: {
			selected: found
				? { id_rt: found.idRt, nama_rt: found.namaRt, rw: found.rw }
				: null,
			selectedRaw: sel,
			rt: [
				{ id_rt: ALL_SLUG, nama_rt: "Semua RT", rw: "" },
				...daftar.map((x) => ({ id_rt: x.idRt, nama_rt: x.namaRt, rw: x.rw })),
			],
			locked: false,
		},
		error: null,
	});
}
