/**
 * Nama ikon, BUKAN komponennya.
 *
 * Model nav ini dipakai `AppShell` dan `HomeMenuGrid` — keduanya Client
 * Component. Dulu `icon` menyimpan komponen lucide (`icon: LayoutDashboard`),
 * yaitu FUNGSI. Fungsi tidak boleh menyeberang batas server→client, dan karena
 * modul ini juga diimpor Server Component (`/surat`, `/`), React melempar
 * "Functions cannot be passed directly to Client Components" — React #441,
 * digest 3472734815 di produksi. Gejalanya: halaman gagal total, Splash
 * "Memuat…" tak pernah hilang, form login tak ter-hydrate. Muncul begitu jalur
 * yang mengaktifkan cabang nav baru (mis. `rw`) dirender.
 *
 * String aman menyeberang batas. Pemetaan nama→komponen hidup di
 * `ikon-nav.tsx` ("use client"), jadi hanya nama yang terserialisasi.
 */
export type NavIconName =
	| "akun"
	| "aduan"
	| "dokumen"
	| "donasi"
	| "kas"
	| "kasrw"
	| "keluarga"
	| "panduan"
	| "pendaftar"
	| "rt"
	| "surat"
	| "suratAntrean"
	| "warga"
	| "dashboard";

export type NavItem = {
	href: string;
	label: string;
	icon: NavIconName;
	/** Shown in the mobile bottom tab bar (primary daily destinations). */
	important?: boolean;
	/** Short caption for the home menu grid tile. */
	desc?: string;
	/** Tailwind classes for the tile icon chip (bg + text). */
	tone?: string;
};
export type NavSection = { title: string; items: NavItem[] };

/**
 * Nav model shared by the desktop sidebar, mobile bottom bar, and home grid.
 *
 * Aturan `important`: bottom bar dibatasi 4 tab (lihat BottomNav). Kelebihannya
 * dipotong dan hilang tanpa jejak, jadi jumlah item important TIDAK BOLEH lebih
 * dari 4 untuk peran apa pun — ada test yang menjaganya. Sisanya diakses dari
 * kisi menu di dashboard.
 *
 * `bisaApprove` sengaja terpisah dari `pengurus`: menyetujui pendaftar warga
 * mengikat akun ke satu KK, kewenangan Ketua/Sekretaris saja.
 */
export function sections(
	pengurus: boolean,
	superadmin: boolean,
	bisaApprove = false,
	rtName = "",
	kelolaAkun = false,
	rw = false,
): NavSection[] {
	const out: NavSection[] = [
		{
			title: "Umum",
			items: [
				{
					href: "/dashboard",
					label: "Dashboard",
					icon: "dashboard" as NavIconName,
					important: true,
					desc: "Ringkasan data",
					tone: "bg-primary/10 text-primary",
				},
				// Satu pintu untuk semua urusan surat: /surat adalah halaman hub yang
				// isinya Surat Saya, Antrean Surat (pengurus), dan Unduh Formulir.
				// Satu tab, bukan tiga.
				{
					href: "/surat",
					label: "Surat",
					icon: "surat" as NavIconName,
					important: true,
					desc: "Ajukan, tinjau, formulir",
					tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
				},
			],
		},
	];
	if (pengurus) {
		out.push({
			title: rtName ? `Data Warga ${rtName}` : "Data Warga",
			items: [
				{
					href: "/keluarga",
					label: "Kartu Keluarga",
					icon: "keluarga" as NavIconName,
					important: true,
					desc: "Kelola KK",
					tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
				},
				{
					href: "/warga",
					label: "Warga",
					icon: "warga" as NavIconName,
					// Data warga hampir selalu dibuka dari KK-nya, bukan langsung.
					desc: "Data warga",
					tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
				},
				{
					href: "/panduan-app",
					label: "Panduan",
					icon: "panduan" as NavIconName,
					// Versi DI DALAM dashboard (Udi 2026-10-21). `/panduan` publik
					// tetap ada untuk tamu; yang ini supaya pengguna yang sudah masuk
					// tidak perlu keluar kerangka aplikasi hanya untuk membaca cara pakai.
					desc: "Cara memakai aplikasi",
					tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
				},
				{
					href: "/aduan",
					label: "Aduan Warga",
					icon: "aduan" as NavIconName,
					// TIDAK di bottom-bar, untuk peran apa pun (Udi 2026-10-21:
					// "menu aduan warga di bottom navbar mobile ganti jadi donasi",
					// lalu "yaudah skip dulu aduannya"). Aduan tetap lengkap di menu
					// hub dashboard dan di sidebar desktop. Kalau nanti ingin
					// dikembalikan, cukup tambahkan `important: true` di sini —
					// jangan lupa menyesuaikan test bottom bar.
					desc: "Tindak lanjuti aduan",
					tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
				},
			],
		});
		// Keuangan dari kisi menu, BUKAN bottom bar: batas 4 tab sudah dipakai
		// Dashboard/Surat/KK/Aduan, dan kas dibuka bulanan — bukan tujuan harian.
		out.push({
			title: "Keuangan",
			items: [
				{
					href: "/kas",
					label: "Kas Warga",
					icon: "kas" as NavIconName,
					desc: "Uang masuk & keluar RT",
					tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
				},
				{
					// Riwayat donasi sendiri TIDAK punya entri nav: ia tombol kecil
					// berikon history di halaman /donasi (Udi 2026-09-24, "donasi saja
					// menunya"). Rutenya tetap ada — notifikasi status donasi
					// menautkan ke /donasi-saya untuk semua peran.
					href: "/donasi",
					label: "Donasi",
					icon: "donasi" as NavIconName,
					// Naik ke bottom-bar 2026-10-21 menggantikan Aduan (Udi:
					// "yaudah skip dulu aduannya" lalu "kalo dilepas yaudah ganti
					// pakai donasi aja"). Pengurus mengelola kegiatan donasi, jadi
					// tab ini berguna untuk mereka juga.
					important: true,
					desc: "Donasi per kegiatan",
					tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
				},
			],
		});
	}
	if (bisaApprove) {
		out.push({
			title: "Persetujuan",
			items: [
				{
					href: "/pendaftar",
					label: "Pendaftar Warga",
					icon: "pendaftar" as NavIconName,
					// Tab keempat pengurus dipakai Aduan Warga; pendaftar sudah punya
					// lonceng di dashboard, jadi cukup dari kisi menu.
					desc: "Setujui akun warga",
					tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
				},
			],
		});
	}
	// Pengurus RW (bukan pengurus RT, bukan superadmin): buku GABUNGAN wilayah
	// RW-nya. Read-only dan cakupannya disaring server (§2 PRD Role RW) — RW 03
	// tak melihat buku RW 04.
	if (rw) {
		// Data warga lintas-RT wilayahnya (Udi 2026-09-23 — "rw harus seperti
		// superadmin untuk data-data warga"). HANYA dua ini: aduan dan dokumen
		// tetap privat per RT, jadi sengaja TIDAK masuk daftar.
		//
		// `important` sejak Udi 2026-09-28 ("bottom navbar ketua rw cuma
		// dashboard dan surat? harus sama kaya ketua RT"). Sebelumnya RW hanya
		// dapat 2 tab: `pengurus` SENGAJA false untuk `rw` (PRD §4) sehingga
		// blok `if (pengurus)` tak pernah jalan — dan satu-satunya sumber
		// `important` untuk KK ada di dalamnya. Akibatnya Ketua RW cuma melihat
		// Dashboard + Surat, padahal KK wilayah dan Kas RW adalah pekerjaan
		// hariannya. Kini 4: Dashboard, Surat, KK, Kas RW.
		out.push({
			title: "Data Warga Wilayah",
			items: [
				{
					href: "/keluarga",
					label: "Kartu Keluarga",
					icon: "keluarga" as NavIconName,
					important: true,
					desc: "KK seluruh RT di wilayah RW",
					tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
				},
				{
					href: "/warga",
					label: "Warga",
					icon: "warga" as NavIconName,
					desc: "Warga seluruh RT di wilayah RW",
					tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
				},
			],
		});
		out.push({
			title: "Wilayah RW",
			items: [
				{
					href: "/kas-rw",
					label: "Kas RW",
					icon: "kasrw" as NavIconName,
					important: true,
					desc: "Buku kas RW sendiri",
					tone: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
				},
				// Donasi MILIK RW, bukan donasi RT (Udi 2026-10-01: "kan aku
				// bilang harus punya donasi sendiri"). Halaman /donasi
				// menyajikan tab global milik RW ini saja; donasi RT tetap
				// privat per RT dan tak pernah ikut tampil di sini.
				{
					href: "/donasi",
					label: "Donasi RW",
					icon: "donasi" as NavIconName,
					// Sengaja BUKAN `important`: bottom bar ketua RW sudah penuh
					// empat tab (dashboard, surat, keluarga, kas-rw) — Udi
					// 2026-09-28. Donasi RW dicapai dari grup Wilayah RW.
					desc: "Kegiatan donasi tingkat RW",
					tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
				},
			],
		});
	}

	// Warga (bukan pengurus, bukan superadmin) dapat Kas Warga READ-ONLY:
	// /kas-saya, bukan /kas (yang punya jalur tulis). Sengaja halaman terpisah
	// — bentuk respons /kas membawa kolom operasional (PRD §6), jalur warga
	// membuangnya. Bottom bar tetap tidak tersentuh: item ini tak `important`.
	//
	// `rw` DIKECUALIKAN: ia tak punya `id_rt` sama sekali, dan ketiga halaman
	// di bawah menyelesaikan RT dari sesi — menu ini cuma mengantarnya ke
	// "Akunmu belum terhubung ke RT mana pun". Pengurus RW punya /kas-rw.
	if (!pengurus && !superadmin && !rw) {
		out.push({
			title: "Keuangan",
			items: [
				{
					href: "/kas-saya",
					label: "Kas Warga",
					icon: "kas" as NavIconName,
					desc: "Uang masuk & keluar RT",
					tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
				},
				{
					// Sama seperti jalur pengurus: status donasi sendiri dicapai dari
					// tombol riwayat di halaman ini, bukan baris menu kedua.
					href: "/donasi-warga",
					label: "Donasi",
					icon: "donasi" as NavIconName,
					// `important` sejak 2026-10-21 — menggantikan Aduan di bottom-bar
					// mobile warga (Udi: "menu aduan warga di bottom navbar mobile
					// ganti jadi donasi"). Blok ini hanya untuk warga, jadi tidak
					// menambah tab ke peran lain.
					important: true,
					desc: "Donasi per kegiatan",
					tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
				},
			],
		});
	}
	// "Manajemen Akun" bukan lagi pintu superadmin: Ketua/Sekretaris RT memakai
	// halaman yang sama untuk melihat akun RT-nya (§5.2). Label menyesuaikan.
	//
	// Pengurus RW juga masuk, dengan dua entri sekaligus (Akun + RT) dan
	// keduanya LIHAT SAJA (PRD Role RW §5.5, §10 Fase 4) — dia pengawas
	// wilayah, bukan pengelola.
	if (kelolaAkun || rw) {
		out.push({
			title: "Management",
			items: [
				{
					href: "/akun",
					label: "Manajemen Akun",
					icon: "akun" as NavIconName,
					desc: superadmin
						? "Kelola pengguna"
						: rw
							? "Akun wilayah RW"
							: "Akun RT kamu",
					tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
				},
				...(superadmin || rw
					? [
							{
								href: "/rt",
								label: "Manajemen RT",
								icon: "rt" as NavIconName,
								desc: rw ? "RT di wilayah RW" : "Tambah & atur RT",
								tone: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
							},
						]
					: []),
			],
		});
	}
	return out;
}

/**
 * Menu di dalam halaman hub /surat. Dipakai halaman itu sendiri.
 *
 * "Dokumen" tinggal di sini, BUKAN sebagai entri sendiri di bagian Data Warga
 * (pindah 2026-09-24 atas permintaan Udi: "rapihkan menunya, jangan redundant").
 *
 * SATU JENIS DOKUMEN (Udi 2026-09-25): dulu ada /formulir (empat formulir PDF
 * statis sebagai contoh) DAN /dokumen/kelola (berkas unggahan pengurus) —
 * terbaca sebagai dua jenis dokumen padahal cuma satu fitur. Formulir statis
 * dihapus; sekarang keduanya satu halaman /dokumen: pengurus mengunggah, warga
 * mengunduh.
 */
/**
 * Menu hub surat.
 *
 * `pengurus` → dapat "Antrean Surat" (tinjau permohonan warga).
 * `rw`       → TIDAK dapat "Surat Saya" (mengajukan surat itu fitur warga
 *              per-RT; `rw` bukan pengurus RT — PRD §4), TAPI dapat "Antrean
 *              Surat" yang sudah disaring ke wilayahnya (PRD baris 167/214).
 *
 * Dulu hanya ada `pengurus`; `rw` yang membuka hub ini menerima daftar kosong
 * atau halaman redirect, jadi "ketua rw tidak bisa buka menu surat".
 */
export function menuSurat(pengurus: boolean, rw = false): NavItem[] {
	const itemAntrean: NavItem = {
		href: "/surat/antrean",
		label: "Antrean Surat",
		icon: "suratAntrean" as NavIconName,
		desc: rw ? "Permohonan surat di wilayah RW" : "Tinjau permohonan warga",
		tone: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
	};
	return [
		// "Surat Saya" = mengajukan/mencetak surat SENDIRI. HANYA warga.
		//
		// Udi 2026-09-28: "pengurus ngga usah ada fitur ajukan surat, pengurus
		// hanya manage surat. approve dll". Jadi pengurus (ketua, sekretaris,
		// superadmin) TIDAK LAGI melihatnya — sebelumnya hanya `rw` yang
		// disembunyikan, dan pengurus RT ikut melihat "Ajukan & cetak surat"
		// padahal tugasnya meninjau permohonan, bukan mengajukan.
		//
		// Sembunyi dari menu SAJA tidak cukup — lihat gerbang di
		// `app/(app)/surat/saya/page.tsx`, karena URL langsung tetap bisa dibuka.
		...(pengurus || rw
			? []
			: [
					{
						href: "/surat/saya",
						label: "Surat Saya",
						icon: "surat" as NavIconName,
						desc: "Ajukan & cetak surat",
						tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
					},
				]),
		...(pengurus || rw ? [itemAntrean] : []),
		{
			href: "/dokumen",
			label: "Dokumen",
			icon: "dokumen" as NavIconName,
			desc: pengurus
				? "Unggah & kelola berkas RT"
				: "Unduh berkas dari pengurus",
			tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
		},
	];
}

/** Item yang muncul di bottom bar, urutan sesuai bagian. */
export function bottomItems(
	pengurus: boolean,
	superadmin: boolean,
	bisaApprove = false,
	kelolaAkun = false,
	rw = false,
): NavItem[] {
	return sections(pengurus, superadmin, bisaApprove, "", kelolaAkun, rw)
		.flatMap((s) => s.items)
		.filter((it) => it.important);
}

export function isActive(pathname: string, href: string): boolean {
	if (href === "/dashboard") return pathname === "/dashboard";
	return pathname === href || pathname.startsWith(`${href}/`);
}
