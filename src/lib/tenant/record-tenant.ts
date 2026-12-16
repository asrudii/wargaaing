import type { Row } from "@/lib/sheets/repo";
import { getAll } from "@/lib/sheets/repo";
import { aggregateFlat } from "@/lib/tenant/aggregate";
import { runWithTenant, type Tenant } from "@/lib/tenant/context";
import { findTenant, listTenants } from "@/lib/tenant/registry";

/**
 * Tenant resolution untuk EDIT/DELETE record yang SUDAH ADA.
 *
 * Prinsip: RT record ditentukan oleh tempat record itu tersimpan — BUKAN oleh
 * pilihan RT superadmin di header (cookie selected_rt). Superadmin mode
 * "Semua RT" melihat daftar gabungan (aggregateFlat, tiap baris bawa _id_rt),
 * jadi edit KK milik RT 01 harus menulis ke spreadsheet RT 01 meskipun
 * superadmin tidak memilih RT apa pun.
 *
 * CREATE record baru TIDAK lewat sini — di sana RT memang harus dipilih
 * (FormRtField + rejectIfAggregate tetap berlaku untuk POST /keluarga).
 *
 * ponytail: lookup = scan semua RT (O(n_rt) reads, cached 60 s per RT).
 * add when: index id→RT dibutuhkan (ratusan RT) — tidak dalam waktu dekat.
 */

/** Cari record by id lintas RT; kembalikan pasangan (tenant, row) atau null. */
export async function findRecordAcrossTenants(
	tab: "keluarga" | "warga",
	idCol: "id_keluarga" | "id_warga",
	id: string,
): Promise<{ tenant: Tenant; row: Row } | null> {
	const rows = await aggregateFlat(tab);
	const found = rows.find((r) => r[idCol] === id);
	if (!found?._id_rt) return null;
	const tenant = await findTenant(found._id_rt);
	if (!tenant) return null;
	return { tenant, row: found };
}

/**
 * Cari record by id pada tabel yang TIDAK punya mode aggregate — `pengaduan`
 * dan `surat` tinggal di spreadsheet RT, jadi id-nya harus dicari RT per RT.
 *
 * Kenapa bukan aggregateFlat: helper itu menyaring `is_aktif !== "FALSE"`,
 * sedangkan aduan/surat tidak memakai soft-delete — kolomnya tidak ada.
 *
 * Dipakai route by-id yang menyelesaikan tenant dari RECORD, bukan dari
 * pilihan RT di header (lihat rejectIfAggregate di jalur mutasi-by-id yang
 * menolak semua aksi superadmin: cookie selected_rt defaultnya kosong).
 */
export async function findRecordPerRt(
	tab: string,
	idCol: string,
	id: string,
): Promise<{ tenant: Tenant; row: Row } | null> {
	const daftar = await listTenants();
	for (const tenant of daftar) {
		const rows = await runWithTenant(tenant, () => getAll(tab));
		const found = rows.find((r) => r[idCol] === id);
		if (found) return { tenant, row: found };
	}
	return null;
}
