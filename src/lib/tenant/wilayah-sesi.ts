import { bolehAgregatSemuaRt } from "@/lib/auth/roles";
import { ALL_SLUG, selectedTenantSlug } from "@/lib/tenant/active";
import { findTenant } from "@/lib/tenant/registry";
import { type WilayahBawaan, wilayahUntuk } from "@/lib/tenant/wilayah";

/**
 * Wilayah yang benar-benar sedang dilihat sesi ini.
 *
 * Kenapa tidak langsung dipanggil dari halaman: superadmin tidak punya id_rt
 * tetap, jadi ada DUA sumber RT aktif — cookie `selected_rt` (dipilih di
 * switcher header) dan mode "Semua RT" saat cookie kosong. Halaman yang hanya
 * membaca session.user.idRt selalu jatuh ke nilai env build-time, dan hero
 * berbunyi "Superadmin · RT 02 / RW 03" bahkan setelah memilih RT 01.
 *
 * Server-side only (membaca cookies).
 */
export async function wilayahSesi(
	user: { idRt?: string | null; role?: string } | null | undefined,
	bawaan: WilayahBawaan,
) {
	// Peran eksplisit, bukan "id_rt kosong" (PRD Role RW §6): `rw` juga tak
	// punya id_rt, dan dengan pemeriksaan lama ia dilaporkan sebagai
	// pengelola aplikasi → hero berbunyi "Semua RT", label milik pengelola.
	// `bolehAgregatSemuaRt` tak meloloskan peran kosong, jadi `user` null
	// tetap tidak pernah masuk cabang ini.
	const pengelolaTanpaRt = bolehAgregatSemuaRt(user?.role) && !user?.idRt;
	// Pengurus RW juga org-wide: tak punya id_rt, dan label env build-time
	// (RT 02) akan menyesatkan — sama kelasnya dengan bug label superadmin.
	//
	// TIDAK mensyaratkan `!user.idRt`. Akun `rw` yang terlanjur dibuat dengan
	// id_rt (sebelum guard `peran-tanpa-rt` ada) tetap harus diperlakukan
	// org-wide: kalau syaratnya `!idRt`, akun itu jatuh ke jalur per-RT dan
	// diperlakukan seperti pengurus RT — inilah "fitur RW rusak" yang terlihat
	// sebagai halaman gagal render lalu "Memuat…" tanpa henti. Peran yang
	// menentukan, bukan ada-tidaknya id_rt.
	const rwTanpaRt = user?.role === "rw";

	// Cookie hanya relevan untuk pengelola tanpa RT tetap; akun per-RT sudah
	// terikat id_rt sendiri dan tidak boleh bisa dibelokkan lewat cookie.
	const slug = pengelolaTanpaRt ? await selectedTenantSlug() : "";
	const modeSemua = !slug || slug === ALL_SLUG;

	if (pengelolaTanpaRt && modeSemua) {
		return wilayahUntuk(null, { namaRt: "Semua RT" }, bawaan, {
			aggregate: true,
		});
	}

	// RW selalu org-wide: dia tak punya RT sendiri, dan cookie `selected_rt`
	// bukan miliknya (switcher itu punya superadmin).
	//
	// Labelnya BUKAN "Semua RT": itu label pengelola aplikasi, dan akun RW yang
	// membacanya akan mengira sedang mengawasi semua RW (§9 no.13). Yang benar:
	// wilayah RW-nya sendiri. `nama` diisi supaya `labelWilayah` (yang kosong
	// saat `rt` kosong) memakai nilai ini, bukan jatuh ke env build-time.
	if (rwTanpaRt) {
		const rwAkun = bawaan.rw?.trim() || "";
		return {
			rt: "",
			rw: rwAkun,
			kelurahan: bawaan.kelurahan_desa,
			kecamatan: bawaan.kecamatan,
			kota: bawaan.kabupaten_kota,
			provinsi: bawaan.provinsi,
			nama: rwAkun ? `RW ${rwAkun}` : "Wilayah RW belum ditetapkan",
		};
	}

	const idRt = user?.idRt || slug;
	return wilayahUntuk(idRt, idRt ? await findTenant(idRt) : null, bawaan);
}
