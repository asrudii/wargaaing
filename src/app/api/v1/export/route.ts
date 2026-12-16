import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";
import { selCsv } from "@/lib/csv";
import { listWarga } from "@/lib/services/keluarga";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { withViewTenant } from "@/lib/tenant/resolve";

/**
 * GET /api/v1/export?format=csv|xlsx — download the warga register (§7.6).
 * Pengurus only. Streams a file; the header order is fixed so the output is
 * stable for downstream tools.
 *
 * Aggregate mode: superadmin "Semua RT" → export warga dari semua RT
 * (dengan kolom _id_rt / _nama_rt untuk membedakan asalnya).
 *
 * ponytail: exports warga only (the operational table), no audit_log write.
 * add when: M7 audit logging lands — log EXPORT with row count + actor.
 */

const COLUMNS = [
	"no_kk",
	"nik",
	"nama_lengkap",
	"jenis_kelamin",
	"tempat_lahir",
	"tanggal_lahir",
	"agama",
	"status_perkawinan",
	"status_hubungan_dalam_keluarga",
	"status_tinggal",
	"status_verifikasi",
];

export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ data: null, error: { code: "UNAUTHORIZED" } },
			{ status: 401 },
		);
	}
	if (!pengurusEfektif(session.user.role, session.user.status)) {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}

	const format =
		new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";

	const rows =
		session.user.role === "superadmin"
			? await withViewTenant(
					req,
					() => listWarga(),
					() => aggregateFlat("warga"),
				)
			: await withViewTenant(req, () => listWarga());
	const stamp = new Date().toISOString().slice(0, 10);

	if (format === "csv") {
		const lines = [
			COLUMNS.join(","),
			...rows.map((r) => COLUMNS.map((c) => selCsv(r[c] ?? "")).join(",")),
		];
		// BOM so Excel opens UTF-8 (Indonesian names) correctly.
		const body = `\uFEFF${lines.join("\r\n")}`;
		return new NextResponse(body, {
			headers: {
				"Content-Type": "text/csv; charset=utf-8",
				"Content-Disposition": `attachment; filename="warga-${stamp}.csv"`,
			},
		});
	}

	const wb = new ExcelJS.Workbook();
	const ws = wb.addWorksheet("Warga");
	ws.addRow(COLUMNS);
	ws.getRow(1).font = { bold: true };
	// NIK/KK as text so leading zeros survive in the sheet (§8).
	ws.getColumn(1).numFmt = "@";
	ws.getColumn(2).numFmt = "@";
	for (const r of rows) ws.addRow(COLUMNS.map((c) => r[c] ?? ""));

	const buffer = await wb.xlsx.writeBuffer();
	return new NextResponse(buffer as ArrayBuffer, {
		headers: {
			"Content-Type":
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			"Content-Disposition": `attachment; filename="warga-${stamp}.xlsx"`,
		},
	});
}
