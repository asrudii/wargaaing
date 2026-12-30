import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listKeluarga, listWarga } from "@/lib/services/keluarga";
import type { Row } from "@/lib/sheets/repo";
import { selectedTenantSlug } from "@/lib/tenant/active";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import type { Tenant } from "@/lib/tenant/context";
import { withViewTenant } from "@/lib/tenant/resolve";
import {
	bolehLihatDataWarga,
	pilihRtWilayah,
	rwAkunSesi,
	wilayahWarga,
} from "@/lib/tenant/rw";

type Register = "warga" | "keluarga";

// Filter hanya mempersempit wilayah yang sudah ditentukan dari akun.
async function bacaWilayah(
	tab: Register,
	wilayah: Tenant[],
	slug: string,
	filterRt: string,
): Promise<Row[]> {
	const pilihan = pilihRtWilayah(wilayah, slug);
	const target = filterRt
		? pilihan.filter((t) => t.idRt === filterRt)
		: pilihan;
	if (!target.length) return [];
	const rows = await aggregateFlat(tab, target);
	// aggregateFlat tidak menambahkan asal untuk satu RT. Pertahankan metadata
	// pada hasil filter agar tautan detail tetap memakai RT yang benar.
	if (target.length === 1 && filterRt) {
		const rt = target[0];
		return rows.map((row) => ({
			...row,
			_id_rt: rt.idRt,
			_nama_rt: rt.namaRt,
		}));
	}
	return rows;
}

export async function daftarPenduduk(
	req: Request,
	tab: Register,
	filter?: (rows: Row[], params: URLSearchParams) => Row[],
) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	if (!bolehLihatDataWarga(session.user.role, session.user.status)) {
		return NextResponse.json(
			{
				data: null,
				error: {
					code: "FORBIDDEN",
					message: "Akun kamu belum disetujui pengurus RT.",
				},
			},
			{ status: 403 },
		);
	}

	const { role } = session.user;
	const params = new URL(req.url).searchParams;
	const filterRt = params.get("filter_rt")?.trim().toLowerCase() ?? "";

	async function bacaTunggal() {
		const rows = await (tab === "warga" ? listWarga() : listKeluarga());
		if (role !== "superadmin" || !filterRt) return rows;
		return rows.filter((row) => row._id_rt === filterRt);
	}
	let rows: Row[];
	if (role === "rw") {
		// RW tidak punya RT tunggal. Bedakan wilayah tak terdaftar (403)
		// dari pilihan di luar wilayah (hasil kosong).
		const wilayah = await wilayahWarga(role, rwAkunSesi(session.user));
		if (!wilayah.length) {
			return NextResponse.json(
				{
					data: null,
					error: {
						code: "RW_TAK_TERDEFINISI",
						message:
							"Wilayah RW akunmu belum terdefinisi. Hubungi pengelola aplikasi.",
					},
				},
				{ status: 403 },
			);
		}
		rows = await bacaWilayah(
			tab,
			wilayah,
			await selectedTenantSlug(req),
			filterRt,
		);
	} else if (role === "superadmin") {
		rows = await withViewTenant(req, bacaTunggal, async () =>
			bacaWilayah(
				tab,
				await wilayahWarga(role, ""),
				await selectedTenantSlug(req),
				filterRt,
			),
		);
	} else {
		rows = await withViewTenant(req, bacaTunggal);
	}
	return NextResponse.json({
		data: filter ? filter(rows, params) : rows,
		error: null,
	});
}
