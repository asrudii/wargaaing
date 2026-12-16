/**
 * Bukti jalur nyata filter kas (task t_4c035895) — dipanggil sekali, bukan CI.
 * Memakai `susunKas` + `bacaFilterKas` dari kode PRODUKSI atas buku contoh,
 * jadi yang dibuktikan bukan salinan aturannya.
 *
 * Jalankan: JITI_ALIAS='{"@":"'$PWD'/src"}' node node_modules/jiti/lib/jiti-cli.mjs scripts/bukti-filter-kas.ts
 */
import assert from "node:assert/strict";
import { bacaFilterKas, KAS_FILTER_PARAMS } from "@/lib/schemas/kas";
import { susunKas } from "@/lib/services/kas";

const BUKU = [
	{
		id_kas: "a",
		tanggal: "2026-09-02",
		jenis: "MASUK",
		kategori: "IURAN",
		nominal: "100000",
		dibuat_pada: "2026-09-02T01:00:00Z",
	},
	{
		id_kas: "b",
		tanggal: "2026-09-05",
		jenis: "MASUK",
		kategori: "DONASI",
		nominal: "50000",
		dibuat_pada: "2026-09-05T01:00:00Z",
	},
	{
		id_kas: "c",
		tanggal: "2026-09-20",
		jenis: "KELUAR",
		kategori: "OPERASIONAL",
		nominal: "30000",
		dibuat_pada: "2026-09-20T01:00:00Z",
	},
	{
		id_kas: "d",
		tanggal: "2026-10-01",
		jenis: "KELUAR",
		kategori: "KEGIATAN",
		nominal: "20000",
		dibuat_pada: "2026-10-01T01:00:00Z",
	},
];

const ids = (r: { rows: { id_kas?: string }[] }) => r.rows.map((x) => x.id_kas);

// 1. Tanpa filter: semuanya, saldo = 100000.
{
	const r = susunKas(BUKU);
	assert.deepEqual(ids(r), ["d", "c", "b", "a"]);
	assert.equal(r.ringkasan.saldo, 100000);
}

// 2. jenis=KELUAR: daftar & keluar tersaring; saldo TIDAK.
{
	const r = susunKas(BUKU, { jenis: "KELUAR" });
	assert.deepEqual(ids(r), ["d", "c"]);
	assert.deepEqual(r.ringkasan, { saldo: 100000, masuk: 0, keluar: 50000 });
}

// 3. kategori lintas bulan.
{
	const r = susunKas(BUKU, { kategori: "KEGIATAN" });
	assert.deepEqual(ids(r), ["d"]);
}

// 4. Rentang inklusif dua ujung.
{
	const r = susunKas(BUKU, { dari: "2026-09-05", sampai: "2026-09-20" });
	assert.deepEqual(ids(r), ["c", "b"]);
}

// 5. Rentang menang atas bulan.
{
	const r = susunKas(BUKU, {
		bulan: "2026-10",
		dari: "2026-09-01",
		sampai: "2026-09-30",
	});
	assert.deepEqual(ids(r), ["c", "b", "a"]);
}

// 6. Nilai ngawur dibuang -> buku tetap utuh, bukan kosong.
{
	const r = susunKas(BUKU, {
		bulan: "agustus",
		jenis: "masuk",
		kategori: "KARANGAN",
		dari: "31-12-2026",
	});
	assert.equal(r.rows.length, 4);
	assert.equal(r.ringkasan.saldo, 100000);
}

// 7. Kategori kosong dihitung LAIN_LAIN.
{
	const r = susunKas(
		[{ id_kas: "x", tanggal: "2026-09-01", jenis: "MASUK", nominal: "7000" }],
		{ kategori: "LAIN_LAIN" },
	);
	assert.deepEqual(ids(r), ["x"]);
}

// 8. Pembaca query string (dipakai ketiga route) — `rt` sengaja tidak ikut.
{
	const q = new URLSearchParams(
		"bulan=2026-09&jenis=MASUK&kategori=IURAN&dari=2026-09-01&sampai=2026-09-30&rt=02&bulan_lain=x",
	);
	const f = bacaFilterKas(q);
	assert.deepEqual(f, {
		bulan: "2026-09",
		jenis: "MASUK",
		kategori: "IURAN",
		dari: "2026-09-01",
		sampai: "2026-09-30",
	});
	assert.ok(!(KAS_FILTER_PARAMS as readonly string[]).includes("rt"));
}

console.log("OK — 8 pemeriksaan filter kas lulus atas kode produksi.");
