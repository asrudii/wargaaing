/**
 * Identitas wilayah untuk ditampilkan ke pengguna.
 *
 * `rtConfig` adalah nilai BUILD-TIME dari env NEXT_PUBLIC_* — dipakai sebagai
 * nilai bawaan saat aplikasi masih single-tenant. Di mode multi-RT, RT aktif
 * bisa berbeda dari env (env tetap "02" sementara pengguna ada di RT 01),
 * jadi komponen yang menampilkan wilayah WAJIB lewat fungsi ini.
 *
 * Berkas ini murni (tanpa process.env tingkat modul) supaya aman diimpor
 * komponen klien; config.ts menyentuh env dan tidak boleh masuk bundel klien.
 */

/** Bentuk sama dengan `rtConfig` — pemanggil cukup mengoper rtConfig. */
export type WilayahBawaan = {
	rt: string;
	rw: string;
	kelurahan_desa: string;
	kecamatan: string;
	kabupaten_kota: string;
	provinsi: string;
};

export type WilayahAktif = {
	rt: string;
	rw: string;
	kelurahan: string;
	kecamatan: string;
	kota: string;
	provinsi: string;
	nama: string;
};

/**
 * Wilayah milik satu RT.
 *
 * `idRt` kosong dan BUKAN aggregate = mode satu RT (registry belum dipakai):
 * jatuh ke nilai bawaan env supaya label tidak pernah kosong.
 *
 * `opts.aggregate` = mode "Semua RT". Di mode ini env TIDAK boleh dipakai:
 * env menunjuk satu RT tertentu, jadi hero superadmin dulu berbunyi
 * "Superadmin · RT 02 / RW 03" padahal switcher mengatakan "Semua RT" —
 * label wilayah milik RT tetangga. Wilayah level-RT dikosongkan; yang tahu
 * wilayah pasti (kelurahan/kecamatan/kota) tetap dari bawaan.
 *
 * Nama RT dari registry; kalau kosong dipakai "RT <id>".
 */
export function wilayahUntuk(
	idRt: string | null | undefined,
	tenant:
		| { namaRt?: string; rw?: string; kelurahan?: string }
		| null
		| undefined,
	bawaan: WilayahBawaan,
	opts?: { aggregate?: boolean },
): WilayahAktif {
	if (opts?.aggregate) {
		return {
			rt: "",
			rw: "",
			kelurahan: tenant?.kelurahan?.trim() || "",
			kecamatan: bawaan.kecamatan,
			kota: bawaan.kabupaten_kota,
			provinsi: bawaan.provinsi,
			nama: tenant?.namaRt?.trim() || "Semua RT",
		};
	}
	const rt = idRt?.trim() || bawaan.rt;
	return {
		rt,
		rw: tenant?.rw?.trim() || bawaan.rw,
		kelurahan: tenant?.kelurahan?.trim() || bawaan.kelurahan_desa,
		kecamatan: bawaan.kecamatan,
		kota: bawaan.kabupaten_kota,
		provinsi: bawaan.provinsi,
		nama: tenant?.namaRt?.trim() || (rt ? `RT ${rt}` : ""),
	};
}

/**
 * "RT 01 / RW 03" — dipakai kartu user & profil.
 *
 * Tanpa nomor RT (mode "Semua RT") kembalikan namanya saja: "RT  / RW 03"
 * dengan nomor kosong lebih buruk daripada tidak menyebut RT sama sekali.
 */
export function labelWilayah(w: WilayahAktif): string {
	if (!w.rt) return w.nama || "";
	return `RT ${w.rt} / RW ${w.rw}`;
}
