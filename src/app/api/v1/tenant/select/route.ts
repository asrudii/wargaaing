import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ALL_SLUG, RW_SLUG } from "@/lib/tenant/active";
import { findTenant, listTenants } from "@/lib/tenant/registry";
import { rwAkunSesi } from "@/lib/tenant/rw";

export const runtime = "nodejs";

const bodySchema = z.object({
	rt: z.string().min(1, "RT wajib dipilih"),
});

/**
 * POST /api/v1/tenant/select — set RT aktif (cookie `selected_rt`).
 *
 * - Superadmin: `_all` atau slug RT mana pun.
 * - Pengurus RW: `_rw` (seluruh wilayahnya) atau RT DI WILAYAHNYA saja.
 *   Divalidasi di sini, bukan hanya disembunyikan dari dropdown: cookie bisa
 *   diset manual, dan tanpa pemeriksaan ini RW 03 cukup mengirim `{"rt":"05"}`
 *   untuk melihat RT di RW lain.
 */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json({ error: "Tidak masuk." }, { status: 401 });
	}
	const peran = session.user.role;
	const bolehPilih =
		(peran === "superadmin" && !session.user.idRt) || peran === "rw";
	if (!bolehPilih) {
		return NextResponse.json(
			{ error: "Hanya pengelola (superadmin tanpa RT) yang perlu pilih RT." },
			{ status: 403 },
		);
	}
	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{ error: parsed.error.issues[0]?.message ?? "Body tidak valid." },
			{ status: 400 },
		);
	}
	const rt = parsed.data.rt.trim();
	const setCookie = (res: NextResponse, nilai: string) => {
		res.cookies.set("selected_rt", nilai, {
			httpOnly: true,
			sameSite: "lax",
			path: "/",
			maxAge: 60 * 60 * 24 * 30,
		});
		return res;
	};

	// "Semua" — artinya beda per peran: superadmin = seluruh registry,
	// rw = seluruh wilayahnya. `_all` dari rw diperlakukan sebagai `_rw`.
	if (rt === ALL_SLUG || rt === RW_SLUG) {
		const nilai = peran === "rw" ? RW_SLUG : ALL_SLUG;
		return setCookie(
			NextResponse.json({ data: { id_rt: nilai }, error: null }),
			nilai,
		);
	}

	const t = await findTenant(rt);
	if (!t) {
		return NextResponse.json(
			{ error: `RT "${rt}" tidak ada di registry.` },
			{ status: 404 },
		);
	}
	// RW hanya boleh memilih RT di wilayahnya — 404, bukan 403: jangan
	// mengonfirmasi keberadaan RT di RW lain.
	if (peran === "rw") {
		const wilayah = rwAkunSesi(session.user);
		const daftar = await listTenants();
		const milik = wilayah
			? daftar.filter((x) => x.rw.trim() === wilayah)
			: [];
		if (!milik.some((x) => x.idRt === t.idRt)) {
			return NextResponse.json(
				{ error: `RT "${rt}" tidak ada di wilayah kamu.` },
				{ status: 404 },
			);
		}
	}
	return setCookie(
		NextResponse.json({ data: { id_rt: t.idRt }, error: null }),
		t.idRt,
	);
}

export async function DELETE() {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json({ error: "Tidak masuk." }, { status: 401 });
	}
	const peran = session.user.role;
	const boleh = (peran === "superadmin" && !session.user.idRt) || peran === "rw";
	if (!boleh) {
		return NextResponse.json({ error: "Tidak perlu." }, { status: 403 });
	}
	const nilai = peran === "rw" ? RW_SLUG : ALL_SLUG;
	const res = NextResponse.json({ data: { ok: true }, error: null });
	res.cookies.set("selected_rt", nilai, {
		path: "/",
		maxAge: 60 * 60 * 24 * 30,
	});
	return res;
}
