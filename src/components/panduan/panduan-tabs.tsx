"use client";

import {
	ClipboardCheck,
	Download,
	FileSignature,
	FileStack,
	FileText,
	HeartHandshake,
	LayoutDashboard,
	MessageSquareWarning,
	Printer,
	ShieldCheck,
	Smartphone,
	UserCog,
	UsersRound,
	Wallet,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Item = { icon: React.ElementType; title: string; body: React.ReactNode };

function Section({ items }: { items: Item[] }) {
	return (
		// Dua kolom di desktop: isinya tujuh kartu teks, satu kolom membuat
		// halaman panduan panjang sekali di layar lebar.
		<div className="grid gap-3 md:grid-cols-2 md:gap-4">
			{items.map((it) => (
				<Card key={it.title} className="h-full gap-0 py-0">
					<CardContent className="flex h-full gap-3 p-4 md:p-5">
						<span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
							<it.icon className="size-[18px]" />
						</span>
						<div className="min-w-0 space-y-1">
							<p className="font-medium text-sm">{it.title}</p>
							<div className="text-muted-foreground text-sm leading-relaxed">
								{it.body}
							</div>
						</div>
					</CardContent>
				</Card>
			))}
		</div>
	);
}

const WARGA: Item[] = [
	{
		icon: Smartphone,
		title: "Pasang ke layar HP (opsional)",
		body: (
			<>
				Android (Chrome): menu titik tiga → <b>Tambahkan ke layar utama</b>.
				iPhone (Safari): tombol Bagikan → <b>Tambah ke Layar Utama</b>. Setelah
				itu Dayamekar bisa dibuka seperti aplikasi biasa.
			</>
		),
	},
	{
		icon: FileText,
		title: "Mendaftarkan data keluarga",
		body: (
			<>
				Dari halaman depan ketuk <b>Daftar Data Keluarga</b>, lalu isi formulir
				bertahap: Data Keluarga → Anggota Keluarga → Review. Wajib ada tepat
				satu <b>Kepala Keluarga</b>. No. KK dan NIK harus 16 digit angka.
				Setelah dikirim, data menunggu diperiksa pengurus RT — kamu tidak perlu
				akun.
			</>
		),
	},
	{
		icon: ClipboardCheck,
		title: "Mengecek status verifikasi",
		body: (
			<>
				Ketuk <b>Cek Status KK</b>, masukkan nomor Kartu Keluarga. Status:{" "}
				<b>Menunggu Verifikasi</b>, <b>Terverifikasi</b>, atau{" "}
				<b>Perlu Perbaikan</b> (baca catatan pengurus lalu kirim ulang data yang
				benar).
			</>
		),
	},
	{
		icon: FileSignature,
		title: "Mengurus surat pengantar lewat aplikasi",
		body: (
			<>
				Ketuk <b>Masuk</b> di kanan atas beranda, lalu masuk dengan Google. Akun
				baru <b>menunggu persetujuan Ketua RT</b>: isi dulu nomor KK, NIK, nama,
				dan no. HP di layar <b>Lengkapi data warga</b>. Setelah disetujui,
				keluar lalu masuk lagi, buka <b>Surat</b> → <b>Surat Saya</b> →{" "}
				<b>Ajukan Surat</b>. Nama, NIK, dan alamat diambil otomatis dari data KK
				— kamu cuma mengisi keperluan. Begitu pengurus menyetujui, tombol{" "}
				<b>Cetak Surat</b> muncul dan suratnya sudah bernomor.
			</>
		),
	},
	{
		icon: Printer,
		title: "Formulir cetak, tanpa akun",
		body: (
			<>
				Tidak punya akun Google atau belum disetujui? Ketuk{" "}
				<b>Unduh Formulir</b> di halaman depan: ada Surat Keterangan Domisili,
				pengantar SKCK, pengantar SKTM, dan pendataan warga baru. Cetak di
				kertas <b>A4</b>, isi pakai tinta hitam atau biru, lalu bawa ke pengurus
				RT beserta lampiran yang tertulis di kartunya. Surat pengantar RT bukan
				dokumen akhir — SKCK dari Kepolisian, SKTM dari kelurahan.
			</>
		),
	},
	{
		icon: Wallet,
		title: "Melihat kas & iuran RT",
		body: (
			<>
				Buka <b>Kas Warga</b>. Isinya uang masuk dan keluar RT, termasuk iuran
				yang kamu bayar. Halaman ini hanya untuk dibaca — pencatatan dilakukan
				pengurus. Kalau ada angka yang tidak cocok, hubungi bendahara RT sebelum
				memprotes di grup.
			</>
		),
	},
	{
		icon: HeartHandshake,
		title: "Donasi per kegiatan",
		body: (
			<>
				Buka <b>Donasi</b> di menu. Pilih kegiatan yang sedang dibuka, tentukan
				nominal, lalu bayar. Riwayat donasimu ada di halaman yang sama, jadi
				kamu tidak perlu mencatat sendiri. Donasi berbeda dari iuran RT: iuran
				wajib, donasi sukarela.
			</>
		),
	},
	{
		icon: MessageSquareWarning,
		title: "Mengirim aduan",
		body: (
			<>
				Buka <b>Aduan</b> di menu, tulis masalahnya selengkap mungkin — sertakan
				patokan lokasi kalau menyangkut tempat. Kamu bisa memantau statusnya
				dari halaman yang sama. Aduan yang jelas lebih cepat ditindaklanjuti
				daripada "kok begini ya".
			</>
		),
	},
	{
		icon: FileStack,
		title: "Dokumen RT",
		body: (
			<>
				Buka <b>Dokumen</b> untuk mengunduh berkas yang dibagikan pengurus:
				surat edaran, laporan, atau formulir. Berkas yang diunggah pengurus
				muncul di sini, jadi tidak perlu lagi meminta lewat chat pribadi.
			</>
		),
	},
	{
		icon: ShieldCheck,
		title: "Tips & privasi",
		body: (
			<>
				Draft tersimpan otomatis di HP. Tidak ada sinyal? Data tetap terkirim
				dan otomatis dikirim ulang saat online. Data hanya dipakai untuk
				administrasi RT/RW. Kalau ada yang salah setelah terverifikasi, hubungi
				pengurus.
			</>
		),
	},
];

const PENGURUS: Item[] = [
	{
		icon: ShieldCheck,
		title: "Masuk & peran",
		body: (
			<>
				Ketuk <b>Masuk Pengurus</b>, login dengan akun Google terdaftar. Akun
				baru harus disetujui superadmin dulu. Peran: sekretaris & ketua (kelola
				+ verifikasi), superadmin (+ manajemen akun).
			</>
		),
	},
	{
		icon: LayoutDashboard,
		title: "Dashboard",
		body: (
			<>
				Ringkasan real-time: total KK, warga aktif, menunggu verifikasi, belum
				diperbarui (&gt;12 bulan), dan demografi (jenis kelamin & usia).
			</>
		),
	},
	{
		icon: ClipboardCheck,
		title: "Verifikasi KK baru",
		body: (
			<>
				Menu <b>Kartu Keluarga</b> → tab <b>Perlu Verifikasi</b>. Periksa data,
				lalu <b>Verifikasi</b> (resmi tercatat) atau <b>Minta Perbaikan</b>{" "}
				(tulis catatan; warga bisa lihat lewat Cek Status).
			</>
		),
	},
	{
		icon: UsersRound,
		title: "Kelola KK & warga",
		body: (
			<>
				Tambah KK manual atau isi otomatis dari foto KK (gunakan KK dummy untuk
				uji coba, jangan data asli). Edit KK, cari & filter warga (NIK
				tersamar), dan set status Pindah/Meninggal di detail warga.
			</>
		),
	},
	{
		icon: Download,
		title: "Ekspor data",
		body: (
			<>
				Tombol <b>Ekspor</b> di dashboard mengunduh data dalam format CSV atau
				XLSX.
			</>
		),
	},
	{
		icon: ClipboardCheck,
		title: "Menyetujui pendaftar warga",
		body: (
			<>
				Menu <b>Pendaftar Warga</b> menampilkan warga yang mendaftar dan
				menunggu keputusanmu. Periksa No. KK, NIK, dan nama klaimnya sebelum
				menyetujui — badge angka di menu = jumlah yang menunggu. Menolak wajib
				disertai alasan; alasannya dibaca warga, jadi tulis yang bisa
				dimengerti.
			</>
		),
	},
	{
		icon: Wallet,
		title: "Mencatat kas & iuran",
		body: (
			<>
				Menu <b>Kas Warga</b> untuk mencatat uang masuk dan keluar RT. Catat
				setiap transaksi saat kejadian — menunda seminggu membuat angkanya sulit
				dicocokkan. Warga bisa melihat halaman ini (hanya baca), jadi angka yang
				salah akan langsung terlihat.
			</>
		),
	},
	{
		icon: HeartHandshake,
		title: "Membuat kegiatan donasi",
		body: (
			<>
				Menu <b>Donasi</b>: buat kegiatan donasi, tentukan target dan
				periodenya. Warga bisa berdonasi tanpa akun lewat halaman publik.
				Setelah kegiatan selesai, tutup donasinya supaya tidak ada pembayaran
				yang masuk ke kegiatan yang sudah lewat.
			</>
		),
	},
	{
		icon: FileStack,
		title: "Membagikan dokumen",
		body: (
			<>
				Menu <b>Dokumen</b>: unggah surat edaran, laporan, atau formulir supaya
				warga bisa mengunduh sendiri. Unggahan di sini langsung muncul di
				halaman Dokumen milik warga — tidak perlu lagi menyebar lewat chat.
			</>
		),
	},
	{
		icon: UserCog,
		title: "Manajemen akun (superadmin)",
		body: (
			<>
				Menu <b>Manajemen Akun</b>: atur peran pengurus dan lihat seluruh akun
				RT. Berbeda dari <b>Pendaftar Warga</b> yang menangani pendaftar baru —
				halaman ini untuk mengelola akun yang sudah ada. Badge angka = jumlah
				akun menunggu persetujuan.
			</>
		),
	},
];

export function PanduanTabs() {
	return (
		<Tabs defaultValue="warga">
			<TabsList className="w-full">
				<TabsTrigger value="warga" className="flex-1">
					Untuk Warga
				</TabsTrigger>
				<TabsTrigger value="pengurus" className="flex-1">
					Untuk Pengurus
				</TabsTrigger>
			</TabsList>
			<TabsContent value="warga">
				<Section items={WARGA} />
			</TabsContent>
			<TabsContent value="pengurus">
				<Section items={PENGURUS} />
			</TabsContent>
		</Tabs>
	);
}
