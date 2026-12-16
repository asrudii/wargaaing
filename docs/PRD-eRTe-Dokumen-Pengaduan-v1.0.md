# PRD eRTe — Fitur Dokumen & Pengaduan (v1.0)

Status: Draft untuk ditinjau
Tanggal: 30 Agustus 2026
Basis: PRD eRTe Data Warga v1.1 (P1–P5, penomoran fase lanjut)
Keputusan produk oleh: Udi (pemilik produk)

---

## 1. Ringkasan Eksekutif

Dua fitur baru di atas basis data warga yang sudah live (`{BASE_URL}`):

- **Dokumen** — warga **login sebagai warga** (akun disetujui Ketua RT lebih dulu), mengajukan permohonan surat pengantar RT, pengurus menyetujui, lalu warga **mencetak sendiri** dari browser. *(Revisi §4.3: semula tanpa login.)*
- **Pengaduan** — warga melapor masalah lingkungan **tanpa login** dengan **identitas wajib**, aduan **tidak pernah tampil publik**, status dilacak lewat **nomor tiket**.

Keputusan yang sudah dikunci pemilik produk:

| Topik | Keputusan | Konsekuensi |
|---|---|---|
| Penerbitan surat | **Opsi C** — wajib di-approve pengurus dulu, baru bisa dicetak | Bukan cetak instan; alur mirip `/daftar-kk` yang sudah ada |
| Identitas pengadu | **Opsi A** — nama + no HP wajib, tidak tampil publik | Bisa ditindaklanjuti; pengadu bertanggung jawab |
| Visibilitas aduan | Tidak pernah publik, hanya pengurus | Menghindari risiko pencemaran nama baik antar warga |

Nilai yang dikejar: warga mengisi data **sekali** dan tidak bolak-balik ke rumah Pak RT; pengurus **tidak menyalin ulang** apa pun karena data warga sudah ada di basis data.

Yang **tidak** dikejar: kecepatan terbit surat. Dengan opsi C surat tidak keluar dalam hitungan detik.

---

## 2. Masalah yang Diselesaikan

Lanjutan pain point PRD v1.1:

- **P3 (sudah tercatat di v1.1)** — "setiap surat mulai dari nol". Bu Sekretaris menyalin ulang nama, NIK, dan alamat dari KK setiap kali ada permintaan surat.
- **P6 (baru)** — warga datang berkali-kali: pertama menanyakan syarat, kedua menyerahkan data, ketiga mengambil surat. Sering gagal karena Pak RT tidak di rumah.
- **P7 (baru)** — aduan warga masuk lewat WhatsApp pribadi pengurus dan tenggelam di antara pesan lain. Tidak ada catatan, tidak ada status, tidak ada bukti sudah ditindaklanjuti.

Dasar hukum bahwa dua urusan ini memang tugas RT (terverifikasi, lihat §3):

- Menyediakan data kependudukan dan membantu pelayanan pemerintahan → **Permendagri 18/2018 Pasal 7 ayat (1)**.
- Menampung dan menyalurkan aspirasi masyarakat → **Permendagri 18/2018 Pasal 5 huruf a**.


---

## 3. Temuan Riset (dengan status verifikasi)

Riset dilakukan lewat sumber primer. Yang **terverifikasi** = teks peraturan/dokumentasi resmi dibaca langsung, atau diukur sendiri di mesin. Yang **belum** = ditandai eksplisit, jangan dipakai sebagai dasar keputusan final.

### 3.1 Dasar hukum tugas RT — TERVERIFIKASI

Sumber: PDF resmi Permendagri 18/2018, diunduh dan diekstrak teksnya.
`https://dpmg.bandaacehkota.go.id/wp-content/uploads/sites/32/2020/09/Permendagri-No.18-TH-2018-LKD-DAN-LAD.pdf`

- **Pasal 7 ayat (1)**: RT dan RW bertugas "membantu Kepala Desa dalam bidang pelayanan pemerintahan" dan "membantu Kepala Desa dalam menyediakan data kependudukan dan perizinan".
- **Pasal 5 huruf a**: fungsi LKD (termasuk RT) adalah "menampung dan menyalurkan aspirasi masyarakat".
- Permendagri 18/2018 **mencabut** Permendagri 5/2007. Jangan mengutip 5/2007 sebagai dasar hukum aktif.

Catatan penting: RT **bukan penerbit dokumen kependudukan**. RT menerbitkan *surat pengantar* — dokumen resminya diterbitkan kelurahan/Disdukcapil. Ini membatasi ambisi fitur: eRTe menghasilkan pengantar, bukan surat akhir.

### 3.2 Kewajiban mengelola pengaduan — TERVERIFIKASI

Sumber: `https://pasal.id/peraturan/uu/uu-no-25-tahun-2009/pasal-36`

**UU 25/2009 Pasal 36** — penyelenggara pelayanan publik wajib: menyediakan sarana pengaduan, mengelola pengaduan **dalam batas waktu tertentu**, menindaklanjuti hasilnya, dan mengumumkan nama serta alamat penanggung jawab pengelola pengaduan.

Implikasi desain: SLA bukan opsional dan penanggung jawab per kategori harus terlihat.

### 3.3 Preseden kanal aduan tanpa akun — TERVERIFIKASI

- **Lapor Padang** (`https://lapor.padang.go.id/`) menyatakan di beranda: *"Pelaporan dapat dilakukan tanpa akun • Status laporan dapat dilacak melalui kode tiket"*. Pola opsi A + nomor tiket punya preseden pemerintah.
- **SP4N-LAPOR!** (`https://www.lapor.go.id/tentang`) punya tiga fitur relevan: **Anonim** (identitas tidak diketahui terlapor/publik), **Rahasia** (isi laporan tidak dapat dilihat publik), dan **Tracking ID** (nomor unik peninjau tindak lanjut).
- **JAKI/JakLapor** DKI punya fitur laporan privat otomatis — aduan warga tidak terbuka ke publik.

Keputusan opsi A sejalan dengan ketiganya: identitas diketahui **pengelola** tetapi tidak publik, dan isi aduan tidak publik.

### 3.4 Jenis surat yang nyata diminta — TERVERIFIKASI

Sumber: daftar layanan Kelurahan Bandungrejosari, Malang.
`https://kelbandungrejosari.malangkota.go.id/layananpublik/adminkel/`

Layanan kelurahan yang **mensyaratkan "Surat Pengantar dari RT/RW"** antara lain: Surat Pengantar Nikah, SKTM, Surat Keterangan Belum Menikah, Pengantar SKCK, Pengantar Izin Keramaian, SKDU (domisili usaha), Surat Pernyataan Ahli Waris, Keterangan Bersih Diri, Pendaftaran TNI/Polri, Pengantar Pindah Nikah.

Contoh syarat konkret (SKTM Kelurahan Dukuh, Salatiga — `https://dukuh.salatiga.go.id/surat-keterangan-tidak-mampu-sktm/`): syarat pertama adalah **Surat Pengantar RT dan RW**, disertai fotokopi KTP/KK dan surat pernyataan bermaterai.

### 3.5 Kekuatan hukum tanda tangan elektronik — TERVERIFIKASI (dan ini membatasi desain)

Sumber: `https://mh.uma.ac.id/tanda-tangan-elektronik` dan `https://bplawyers.co.id/2024/04/25/menilik-keabsahan-tanda-tangan-elektronik-pada-sebuah-dokumen`, keduanya mengutip **PP 71/2019 Pasal 59–60**.

PP 71/2019 membagi tanda tangan elektronik menjadi dua:

1. **Tersertifikasi** (Pasal 60 ayat (3)) — wajib memenuhi keabsahan kekuatan hukum Pasal 59 ayat (3), **menggunakan sertifikat elektronik dari Penyelenggara Sertifikasi Elektronik (PSrE) Indonesia**, dan dibuat dengan perangkat pembuat TTE tersertifikasi.
2. **Tidak tersertifikasi** (Pasal 60 ayat (4)) — dibuat **tanpa** jasa PSrE.

**Konsekuensi langsung untuk eRTe:** approval digital di aplikasi ini adalah TTE **tidak tersertifikasi**. Ia bukan pengganti tanda tangan dan cap basah. Karena itu:

> Surat hasil eRTe tetap WAJIB memuat blok tanda tangan basah + ruang cap. Klaim "sah karena sudah di-approve di sistem" tidak boleh muncul di UI maupun di badan surat.

Ini menjawab pertanyaan yang sengaja tidak kutebak sebelumnya: **QR tidak menggantikan tanda tangan basah.** QR hanya alat autentikasi bahwa nomor surat itu benar keluar dari sistem.

### 3.6 Risiko pidana pemalsuan surat — TERVERIFIKASI sebagian

Sumber: `https://www.hukumonline.com/klinik/a/unsur-unsur-dan-bentuk-pemalsuan-dokumen-lt54340fa96fb6c`

Pemalsuan surat diatur **Pasal 263–276 KUHP lama** dan **Pasal 391–400 UU 1/2023 (KUHP baru)**. Ancaman pada Pasal 391 UU 1/2023: pidana penjara **paling lama 6 tahun** bila penggunaan surat palsu dapat menimbulkan kerugian.

**Belum terverifikasi:** tanggal pasti berlakunya KUHP baru (sumber menyebut "3 tahun sejak diundangkan, yaitu 2026"). Tidak perlu dipastikan untuk PRD ini — yang relevan: memalsukan surat berkop RT adalah tindak pidana, dan itu alasan kuat memilih opsi C.

### 3.7 Batas Vercel Hobby — TERVERIFIKASI

Sumber: `https://vercel.com/docs/functions/limitations` (dibaca 30 Agustus 2026).

| Batas | Nilai Hobby |
|---|---|
| Memori maksimum | 2 GB |
| Durasi maksimum | 300 s |
| Ukuran bundle (uncompressed) | 250 MB |

Jadi durasi bukan hambatan. Yang jadi hambatan adalah **ukuran bundle**, dan itu mematikan opsi Chromium headless.

### 3.8 Ukuran pustaka — DIUKUR SENDIRI

Diukur langsung di mesin (`du -sh node_modules/...`), bukan dari klaim dokumentasi:

| Paket | Ukuran terpasang |
|---|---|
| `qrcode.react` | 148 KB |
| `uqr` | 100 KB |
| `qrcode` | 260 KB |
| `pdf-lib` | 25 MB |
| `jspdf` | 29 MB |
| `@react-pdf/renderer` | 2,6 MB |
| `googleapis` (sudah terpasang) | 209 MB |

Catatan yang penting: `googleapis` sendirian sudah **209 MB** dari kuota 250 MB. Menambah pustaka PDF server-side berisiko menembus batas bundle. Ini argumen teknis terkuat untuk mencetak lewat browser, bukan membuat PDF di server.

### 3.9 Bukti CSS print menghasilkan A4 presisi — DIUJI SENDIRI

Kubuat berkas HTML surat lengkap (kop, tabel data, blok tanda tangan, QR nyata hasil `npx qrcode`), lalu kurender dengan Chromium.

Hasil: PDF 1 halaman, `MediaBox [0, 0, 595.92, 842.88]` — **tepat ukuran A4** (595×842 pt). QR ter-embed sebagai PNG data URL, 1652 byte.

Kesimpulan: `@page { size: A4; margin: 2cm 2.5cm }` + `window.print()` sudah cukup menghasilkan surat presisi tanpa satu pun dependency PDF. Nol tambahan bundle.

---

## 4. Fitur A — Dokumen (Surat Pengantar)

### 4.1 Keputusan arsitektur: cetak dari browser, bukan PDF server

| Opsi | Bundle | Jalan di Hobby? | Putusan |
|---|---|---|---|
| **HTML + CSS `@media print`** | **0 KB** | Ya | **DIPILIH** |
| `@react-pdf/renderer` | 2,6 MB | Ya | Cadangan |
| `pdf-lib` | 25 MB | Berisiko (googleapis sudah 209 MB) | Tidak |
| `jspdf` | 29 MB | Berisiko | Tidak |
| Chromium headless | > 250 MB | **Tidak** | Ditolak |

Alasan: sudah terbukti menghasilkan A4 presisi (§3.9), nol dependency, dan warga tetap bisa "Simpan sebagai PDF" dari dialog cetak browser di HP maupun desktop.

`ponytail:` cetak lewat browser adalah ceilingnya — kalau nanti butuh arsip PDF tersimpan di server (misal untuk audit kelurahan), naik ke `@react-pdf/renderer`, bukan pdf-lib.

### 4.2 Jenis surat untuk rilis pertama

Dibatasi **4 jenis** yang datanya sudah 100% ada di basis data warga, sehingga tidak ada field tambahan yang perlu diisi warga:

1. **Surat Keterangan Domisili** — paling sering diminta, datanya murni dari KK.
2. **Surat Pengantar Umum** — kolom "keperluan" bebas, menutup kebutuhan tak terduga.
3. **Surat Keterangan Tidak Mampu (pengantar)** — syarat pertama SKTM kelurahan (§3.4).
4. **Surat Pengantar SKCK** — kebutuhan rutin pencari kerja.

Ditunda sengaja: Pengantar Nikah (butuh data calon pasangan + orang tua, form-nya besar), Ahli Waris (butuh data pewaris dan seluruh ahli waris, rawan sengketa), Izin Keramaian (butuh detail acara dan tetangga terdampak).

### 4.3 Alur pengguna

**Revisi arahan pemilik produk (setelah implementasi v1 alur terbuka):** dokumen **bukan layanan publik**. Surat hanya untuk warga, dan warga harus **login sebagai warga** dengan akun yang **disetujui Ketua RT lebih dulu**. Alasannya kuat: surat pengantar RT dipakai untuk KTP, KK, akta, nikah, dan kadang jadi syarat pinjol (§3.6) — siapa pun yang tahu satu No. KK + NIK tidak boleh bisa memesan surat atas nama orang lain.

**Warga (wajib akun):**

1. Masuk lewat Google di `/masuk`. Akun baru otomatis berstatus `pending` — tanpa akses apa pun.
2. Layar "Lengkapi data warga": isi **No. KK** (16 digit), **NIK**, **nama**, **no. HP**. Ini disebut *klaim* — belum berarti apa-apa sampai disetujui.
3. Sistem langsung memberi tahu kalau klaim pasti ditolak (KK tak ada, KK belum diverifikasi, NIK bukan anggota KK itu) tanpa membocorkan data KK. Klaim boleh diperbaiki berkali-kali selama masih `pending`.
4. Tunggu Ketua RT menyetujui. Setelah disetujui: keluar lalu masuk lagi (sesi lama masih membawa status `pending`).
5. Buka **Surat Saya** → **Ajukan Surat** → pilih jenis + keperluan + no. HP. **Tidak ada input identitas sama sekali**: nama/NIK/alamat diambil server dari akun.
6. Pantau statusnya di daftar **Surat Saya** — tidak ada lagi halaman cek tiket publik.
7. Setelah disetujui: tombol **"Cetak Surat"** di kartu suratnya.

**Ketua RT / Sekretaris (approval registrasi):**

1. Lonceng dashboard: "2 warga menunggu persetujuan".
2. `/pendaftar` → kartu per pendaftar berisi klaimnya **beserta bukti pencocokan server**: KK ditemukan atau tidak, alamat KK, nama menurut basis data vs nama yang diklaim, dan peringatan bila NIK itu sudah dipakai akun aktif lain.
3. **Setujui** → server mencocokkan ULANG klaim (klaim bisa berubah setelah halaman dibuka), lalu menulis `id_keluarga_terkait` ke akun. **Tolak** → wajib alasan, tampil ke warga.
4. Tidak bisa menyetujui registrasi akun sendiri.

**Pengurus (antrean surat, login):**

1. Panel **Notifikasi** di dashboard: "3 permohonan surat menunggu persetujuan" (satu panel untuk antrean surat, aduan baru, dan pendaftar warga; tidak dirender kalau semuanya kosong).
2. `/surat/antrean` → kartu per permohonan: pemohon, jenis surat, keperluan, tanggal.
3. Tinjau → **Setujui** (nomor surat dialokasikan saat ini) atau **Tolak** (wajib alasan, tampil ke warga).

Kunci desain: warga **tidak pernah mengisi ulang** nama/NIK/alamat — dan sejak revisi ini, **tidak bisa** mengisinya. Identitas datang dari `id_keluarga_terkait` + `nik_klaim` di baris akun, yang hanya ditulis server saat Ketua RT menyetujui registrasi. Kalau data di sistem salah, warga memperbaiki data KK dulu.

### 4.4 Penomoran surat — anti tabrakan

Format: `NNN/RT{rt}-RW{rw}/{bulan romawi}/{tahun}` → contoh `012/RT03-RW05/VIII/2026`.

Masalah: dua pengurus menyetujui bersamaan bisa mengambil nomor sama. Google Sheets tidak punya transaksi.

Solusi (terverifikasi mekanismenya): pakai **`spreadsheets.values.append`**, yang mengembalikan **`updatedRange`** — rentang baris hasil yang **ditentukan server**, bukan client. Nomor urut diturunkan dari nomor baris di `updatedRange`. Dua approval bersamaan mendapat dua baris berbeda, sehingga dua nomor berbeda. Tidak perlu lock.

`ponytail:` nomor urut = nomor baris sheet. Cukup untuk satu RT. Kalau nanti multi-RT dalam satu spreadsheet, ganti ke counter per-RT dengan Apps Script LockService.

### 4.5 Verifikasi keaslian

Setiap surat disetujui mendapat **kode verifikasi 8 karakter acak** (bukan nomor urut — nomor urut mudah ditebak).

- QR di sudut kanan bawah surat → `{BASE_URL}/verifikasi/{kode}`.
- Halaman verifikasi publik menampilkan **minimal**: jenis surat, nomor surat, tanggal terbit, status (berlaku/dibatalkan), dan nama pemohon **disamarkan sebagian** (mis. `BUDI S***`).
- Halaman verifikasi **tidak** menampilkan NIK, alamat lengkap, atau no HP. Siapa pun bisa memindai QR, jadi halaman itu publik — data pribadi tidak boleh bocor lewat situ (UU 27/2022).

### 4.6 Yang WAJIB ada di badan surat

Konsekuensi §3.5 (TTE tidak tersertifikasi):

- Blok tanda tangan basah + ruang cap RT. **Tidak boleh dihilangkan.**
- Tidak ada klaim "surat ini sah secara elektronik".
- Teks kecil: "Keaslian nomor surat dapat diperiksa di {BASE_URL}/verifikasi".

`@page { size: A4 portrait; margin: 2cm 2.5cm }`, huruf serif 12pt (konvensi surat dinas), `print-color-adjust: exact` hanya bila kop berwarna.

---

## 5. Fitur B — Pengaduan

### 5.1 Keputusan: opsi A (beridentitas, tidak publik)

- Nama + no HP **wajib**. Tidak ada mode anonim.
- Aduan **tidak pernah** tampil publik. Hanya pengurus yang bisa melihat isi.
- Warga melacak statusnya sendiri lewat nomor tiket.

Alasan aduan tidak dipublikasikan: aduan sering menyebut warga lain ("tetangga saya membakar sampah tiap pagi"). Mempublikasikannya berisiko menjadi pencemaran nama baik, dan RT bukan lembaga yang punya kapasitas memoderasi itu. Preseden: JAKI menerapkan laporan privat otomatis, SP4N-LAPOR! punya mode Rahasia (§3.3).

Alasan identitas wajib: pengurus perlu bisa menghubungi pengadu untuk klarifikasi ("rumah nomor berapa?"), dan aduan beridentitas menekan laporan iseng. No HP **tidak** ditampilkan ke pengurus lain selain yang menangani.

### 5.2 Kategori aduan

Sengaja pendek — daftar panjang membuat warga bingung memilih dan salah kategori:

| Kategori | Contoh | Penanggung jawab lazim |
|---|---|---|
| Sampah & kebersihan | Sampah menumpuk, tidak diangkut | RT / dinas kebersihan |
| Saluran air & banjir | Gorong-gorong tersumbat | RT / RW |
| Jalan & fasilitas umum | Jalan berlubang, PJU mati | RW / kelurahan |
| Keamanan & ketertiban | Ronda tidak jalan, pencurian | RT / linmas |
| Kebisingan & gangguan | Suara berlebihan larut malam | RT |
| Lainnya | Bebas | RT |

"Sengketa antar warga" **tidak** dijadikan kategori. Itu ranah mediasi tatap muka, bukan tiket. Bila warga memilih "Lainnya" dan isinya sengketa, pengurus mengarahkan ke musyawarah.

### 5.3 Status dan SLA

UU 25/2009 Pasal 36 mewajibkan pengelolaan "dalam batas waktu tertentu" (§3.2), jadi SLA harus eksplisit:

| Status | Arti | Target |
|---|---|---|
| `MENUNGGU` | Belum dibaca pengurus | — |
| `DITERIMA` | Sudah dibaca, akan ditangani | 2 hari kerja |
| `DIPROSES` | Sedang ditangani | 7 hari kerja |
| `SELESAI` | Tuntas, wajib ada catatan tindakan | — |
| `DITOLAK` | Bukan wewenang RT / tidak cukup bukti | wajib alasan |
| `DITERUSKAN` | Diteruskan ke RW/kelurahan | wajib keterangan tujuan |

`DITERUSKAN` ada karena banyak aduan (jalan rusak, PJU) memang bukan wewenang RT. Tanpa status ini pengurus terpaksa memilih antara berbohong `SELESAI` atau `DITOLAK` yang terkesan menolak warga.

Setiap perubahan status mencatat **siapa** dan **kapan** — jejak audit sekaligus bukti kepatuhan Pasal 36.

### 5.4 Foto lampiran — ditunda

Aduan tanpa foto lebih sulit ditindak, tapi foto berarti penyimpanan berkas. Vercel Hobby tidak punya penyimpanan berkas permanen gratis, dan Google Drive via service account punya jebakan: **service account tidak punya kuota penyimpanan sendiri** (temuan riset), sehingga unggahan gagal `storageQuotaExceeded` kecuali memakai Shared Drive (butuh Workspace berbayar) atau folder milik akun pengguna.

Rilis pertama: **tanpa foto**. Warga diminta menulis lokasi spesifik ("depan rumah No. 12, RT 03"). Bila foto benar-benar dibutuhkan, jalan termurah adalah folder Drive milik akun Google pribadi pengurus yang dibagikan ke service account — dan itu keputusan terpisah karena menyangkut kuota 15 GB akun pribadi.

`ponytail:` tanpa lampiran foto. Tambahkan saat ada keluhan nyata dari pengurus bahwa aduan tak bisa ditindak tanpa gambar.

### 5.5 Anti-abuse

Mengikuti pola `docs/anti-spam-daftar-kk.md` yang sudah ada:

- **Honeypot** field tersembunyi — bot mengisi, manusia tidak.
- **Rate limit per IP**: maksimal 3 aduan / jam.
- **Validasi No. HP** format Indonesia (`08xx`, 10–13 digit).
- **Panjang isi minimum** 20 karakter — menahan "test", "halo".
- Nomor tiket **acak**, bukan berurutan. Tiket berurutan memungkinkan orang lain menebak tiket dan membaca aduan warga lain (IDOR).

---

## 6. Model Data (Google Sheets)

Dua tab baru. Kolom `id` = ULID/nanoid, bukan nomor urut.

**Tab `surat`:**

`id_surat` · `nomor_tiket` · `jenis_surat` · `status_surat` · `nomor_surat` · `kode_verifikasi` · `id_keluarga` · `no_kk` · `nama_pemohon` · `nik_pemohon` · `tempat_lahir` · `tanggal_lahir` · `jenis_kelamin` · `agama` · `pekerjaan` · `status_perkawinan` · `kewarganegaraan` · `alamat` · `blok_gang` · `rt` · `rw` · `kelurahan_desa` · `kecamatan` · `keperluan` · `no_hp` · `catatan_pengurus` · `disetujui_oleh` · `tanggal_terbit` · `dibuat_pada` · `diperbarui_pada` · **`email_pemohon`**

Identitas disimpan sebagai **snapshot**, bukan referensi: surat yang sudah terbit harus tetap memuat data seperti saat diterbitkan walau data warga berubah. `email_pemohon` adalah pemilik surat — dasar semua pemeriksaan hak akses (lihat & cetak).

Status: `MENUNGGU` → `DISETUJUI` / `DITOLAK` → (opsional) `DIBATALKAN`.

**Tab `users` (diperluas untuk registrasi warga):**

`email` · `nama` · `role` · `id_keluarga_terkait` · `is_aktif` · `status` · **`no_kk_klaim`** · **`nik_klaim`** · **`nama_klaim`** · **`no_hp`** · `diperbarui_oleh` · `dibuat_pada` · `diperbarui_pada`

Kolom `*_klaim` adalah **klaim warga**, bukan fakta terverifikasi — dipisah namanya supaya tidak pernah tertukar dengan data resmi di tab `warga`. `id_keluarga_terkait` hanya ditulis server saat Ketua RT menyetujui, dan itulah satu-satunya pintu identitas untuk permohonan surat.

**Tab `pengaduan`:**

`id` · `nomor_tiket` · `kategori` · `isi` · `lokasi` · `nama_pengadu` · `hp_pengadu` · `status` · `catatan_tindakan` · `ditangani_oleh` · `dibuat_pada` · `diperbarui_pada`

Keduanya menyimpan data pribadi → tunduk UU 27/2022. Konsekuensi: consent eksplisit di form (pola yang sudah dipakai `/daftar-kk`), dan `hp_pengadu` tidak pernah masuk respons API publik.

---

## 7. Endpoint

**Publik (tanpa login):**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/publik/verifikasi/{kode}` | Verifikasi keaslian surat (data disamarkan) |
| POST | `/api/v1/publik/pengaduan` | Kirim aduan |
| GET | `/api/v1/publik/cek-pengaduan` | Cek status aduan |
| POST | `/api/v1/publik/keluarga` | Daftar data KK baru |
| GET | `/api/v1/publik/cek-kk` | Cek status verifikasi KK |

Endpoint publik surat **dihapus** pada revisi §4.3. Yang tersisa publik hanyalah verifikasi keaslian — itu memang harus bisa dibuka petugas kelurahan tanpa akun, dan datanya sudah disamarkan.

**Warga login (status `aktif`):**

| Method | Path | Fungsi |
|---|---|---|
| GET/PUT | `/api/v1/registrasi/klaim` | Lihat / isi klaim identitas (hanya saat `pending`) |
| POST | `/api/v1/surat/ajukan` | Ajukan permohonan surat (identitas dari akun) |
| GET | `/api/v1/surat/saya` | Daftar surat milik sendiri |
| POST | `/api/v1/surat/cetak` | Data lengkap untuk halaman cetak (hanya milik sendiri) |

**Pengurus (wajib login + role):**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/registrasi` | Antrean registrasi warga + bukti pencocokan (Ketua/Sekretaris) |
| PATCH | `/api/v1/registrasi` | Setujui / tolak registrasi (Ketua/Sekretaris) |
| GET | `/api/v1/surat` | Daftar permohonan (filter status) |
| PATCH | `/api/v1/surat/{id}` | Setujui / tolak (Ketua/Sekretaris) |
| GET | `/api/v1/pengaduan` | Daftar aduan |
| PATCH | `/api/v1/pengaduan/{id}` | Ubah status + catatan |

Nomor tiket surat **bukan lagi kapabilitas akses**: hak akses ditentukan `email_pemohon` vs email sesi, jadi tiket yang bocor tidak membuka surat orang lain. Tiket aduan masih memakai pola kapabilitas (§5.5) karena aduan tetap terbuka tanpa akun.

---

## 8. UX — mengikuti preferensi yang sudah berlaku di eRTe

Konsisten dengan pola yang sudah ada di aplikasi (bukan pola baru):

- **Mobile-first.** Antrean pengurus di HP = **kartu tap-able**, bukan tabel. Tabel hanya di desktop.
- **Filter dilipat** ke satu tombol + popover, bukan deretan chip.
- **Load more** di HP, **pagination bernomor** di desktop.
- **Tanpa jargon.** Tidak ada kata "tiket" sendirian tanpa penjelasan; label yang dipakai: "Nomor Bukti Permohonan". Tidak ada kata "SLA" di UI warga — ditulis "Perkiraan selesai: 7 hari kerja".
- **Input angka** pakai `DigitsInput` yang sudah ada (No. KK/NIK, 16 digit, keypad numerik).
- **Field wajib** ditandai asterisk merah + `sr-only`, legend sekali di atas form — pola yang sudah dipasang di form KK.
- **PublicHeader** dipakai di semua halaman baru, supaya tidak mengulang temuan audit "dead-end navigasi".
- Nomor tiket ditampilkan besar, `font-mono`, dengan tombol **Salin** — warga di HP tidak bisa diandalkan menyalin manual.

Halaman baru:

| Path | Untuk | Isi |
|---|---|---|
| `/surat` | Warga | Pilih jenis surat |
| `/surat/ajukan` | Warga | Form permohonan |
| `/cek-surat` | Warga | Cek status pakai tiket |
| `/surat/cetak/{tiket}` | Warga | Halaman siap cetak |
| `/verifikasi/{kode}` | Publik | Verifikasi keaslian |
| `/pengaduan` | Warga | Form aduan |
| `/cek-pengaduan` | Warga | Cek status aduan |
| `/surat/antrean` | Pengurus | Antrean permohonan |
| `/pengaduan/kelola` | Pengurus | Kelola aduan |

---

## 9. Rencana Rilis

Dipecah supaya ada yang bisa dipakai lebih cepat, bukan dua fitur sekaligus.

**Fase 2a — Pengaduan (lebih dulu, sengaja).**
Alasannya: lingkupnya lebih kecil, tidak butuh penomoran surat maupun halaman verifikasi, tidak ada risiko hukum dokumen, dan langsung menyelesaikan P7 (aduan tenggelam di WhatsApp). Bagus untuk memvalidasi pola "tiket + antrean pengurus" sebelum dipakai fitur yang lebih berisiko.

1. Tab sheet `pengaduan` + skema Zod
2. Endpoint publik POST/GET + anti-abuse
3. Form warga + halaman cek status
4. Antrean pengurus (kartu di HP, tabel di desktop)
5. Lonceng jumlah aduan baru di dashboard

**Fase 2b — Dokumen.**

1. Tab sheet `surat` + skema Zod, 4 jenis surat
2. Pencocokan No. KK + NIK ke data warga terverifikasi
3. Form permohonan + tiket
4. Antrean pengurus + approve/reject
5. Alokasi nomor surat lewat `updatedRange`
6. Template surat cetak (CSS `@media print`) + QR
7. Halaman verifikasi publik

**Definisi selesai per fase:** `next build` exit 0, tsc 0 error, biome bersih, vitest lulus, dan pengujian nyata di peramban terhadap situs live (bukan hanya lokal) — sesuai pelajaran dari audit sebelumnya bahwa bug hidrasi hanya terlihat di deployment nyata.

---

## 10. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Warga menganggap surat cetakan sudah sah tanpa ttd | Surat ditolak kelurahan; nama RT tercemar | Blok ttd basah wajib; peringatan eksplisit di halaman cetak |
| Surat dicetak berulang dan disebar | Beredar salinan tak terkendali | Kode verifikasi + status bisa `DIBATALKAN` |
| Aduan berisi tuduhan ke warga lain | Potensi pencemaran nama baik | Tidak pernah publik; pengurus memverifikasi sebelum bertindak |
| Nomor surat tabrakan | Dua surat bernomor sama | Alokasi via `updatedRange` dari server |
| Kuota Google Sheets terlampaui | Aplikasi mati | Cache 60s yang sudah ada; tanpa unggah berkas |
| Pengurus tidak pernah membuka antrean | Warga menunggu selamanya | Lonceng di dashboard + rencana notifikasi email (sudah di antrean pekerjaan) |
| Bundle menembus 250 MB | Deploy gagal | Nol dependency PDF; cetak lewat browser |

---

## 11. Keputusan yang Sudah Diambil (semula terbuka)

Diputuskan sendiri saat implementasi Fase 2b karena Udi minta dikerjakan sampai
beres tanpa menunggu konfirmasi. **Semua bisa diubah**, dan kolom "cara ubah"
menyebut berkas yang perlu disentuh.

| # | Pertanyaan | Keputusan | Alasan | Cara ubah |
|---|---|---|---|---|
| 1 | Nomor surat: satu urutan atau per jenis? | **Satu urutan**, format `001/RT03-RW05/VIII/2026` | Satu ledger = mustahil tabrakan. Per jenis butuh 6 penghitung terpisah tanpa manfaat nyata bagi warga. | `alokasiNomorUrut()` di `src/lib/services/surat.ts` |
| 2 | Siapa boleh menyetujui? | **Ketua, Sekretaris, Superadmin** | Ketua sering tidak di tempat — itu justru masalah yang mau dipecahkan. Bendahara & pengurus lain tetap bisa melihat antrean, tidak bisa menerbitkan nomor. | `BOLEH_APPROVE` di `src/app/api/v1/surat/[id]/route.ts` |
| 3 | Kop surat | **Kop teks tanpa logo** | Belum ada berkas kop resmi. Kop teks tetap sah; logo bisa ditambahkan nanti tanpa mengubah alur. | `src/components/surat/surat-paper.tsx` |
| 4 | Masa berlaku | **30 hari, dicantumkan di surat** | Batas atas praktik kelurahan (14–30 hari). Tercetak di kaki surat dan dipakai halaman verifikasi untuk menandai `KEDALUWARSA`. | `MASA_BERLAKU_HARI` di `src/lib/services/surat-nomor.ts` |

### Yang masih benar-benar terbuka

- **Kelayakan lapangan**: belum dipastikan kelurahan setempat mau menerima
  pengantar RT yang dicetak sendiri warga. Ini pertanyaan lapangan, bukan
  teknis — perlu Udi yang menanyakan. Kalau ditolak, alur tetap berguna sebagai
  antrean internal, tapi klaim "warga cetak sendiri" harus dicabut.


---

## 12. Yang Sengaja TIDAK Dikerjakan

- **PDF di server** — CSS print sudah cukup, dan googleapis sudah memakan 209 MB dari 250 MB.
- **Tanda tangan elektronik tersertifikasi** — butuh PSrE berbayar (§3.5). Ttd basah tetap gerbang keabsahan.
- **Lampiran foto aduan** — kuota penyimpanan service account (§5.4).
- **Aduan publik / papan pengumuman aduan** — risiko hukum antar warga.
- **Notifikasi WhatsApp** — API resmi berbayar. Email dulu, sesuai antrean pekerjaan yang sudah ada.
- **Surat Pengantar Nikah, Ahli Waris, Izin Keramaian** — form besar, data di luar basis data warga. Fase berikutnya.

---

## Lampiran A — Sumber

Terverifikasi (dibaca langsung / diukur sendiri):

- Permendagri 18/2018 (PDF resmi) — `https://dpmg.bandaacehkota.go.id/wp-content/uploads/sites/32/2020/09/Permendagri-No.18-TH-2018-LKD-DAN-LAD.pdf`
- UU 25/2009 Pasal 36 — `https://pasal.id/peraturan/uu/uu-no-25-tahun-2009/pasal-36`
- SP4N-LAPOR! fitur Anonim/Rahasia/Tracking ID — `https://www.lapor.go.id/tentang`
- Lapor Padang (tanpa akun + kode tiket) — `https://lapor.padang.go.id/`
- Layanan kelurahan yang mensyaratkan pengantar RT/RW — `https://kelbandungrejosari.malangkota.go.id/layananpublik/adminkel/`
- Syarat SKTM — `https://dukuh.salatiga.go.id/surat-keterangan-tidak-mampu-sktm/`
- PP 71/2019 Pasal 59–60 (TTE tersertifikasi vs tidak) — `https://mh.uma.ac.id/tanda-tangan-elektronik`, `https://bplawyers.co.id/2024/04/25/menilik-keabsahan-tanda-tangan-elektronik-pada-sebuah-dokumen`
- Pemalsuan surat Pasal 391 UU 1/2023 — `https://www.hukumonline.com/klinik/a/unsur-unsur-dan-bentuk-pemalsuan-dokumen-lt54340fa96fb6c`
- Batas Vercel Hobby — `https://vercel.com/docs/functions/limitations`
- Ukuran pustaka & uji render A4 — diukur/diuji sendiri di mesin, 30 Agustus 2026

Belum terverifikasi (jangan dipakai sebagai dasar keputusan):

- Tanggal pasti berlakunya KUHP baru (UU 1/2023)
- Apakah kelurahan tertentu menerima pengantar RT hasil cetak sendiri — **perlu dikonfirmasi ke kelurahan setempat sebelum rilis**
- Masa berlaku standar surat pengantar RT (bervariasi antar daerah)
