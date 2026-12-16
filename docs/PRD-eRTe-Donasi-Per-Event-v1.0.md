# PRD: Donasi Per Event (eRTe)

Status: Draft untuk review Udi
Tanggal: 2026-09-14
Bergantung pada: PRD eRTe Kas & Iuran v1.0 (tab `kas`, sudah live)

## 1. Konteks

Sudah ada dua hal di eRTe:
- **Kas & Iuran** (`src/lib/services/kas.ts`, tab `kas`) — buku besar append-only
  untuk uang masuk/keluar RT. `KATEGORI_KAS.MASUK` sudah punya nilai `"DONASI"`.
- **Pengaduan** (`src/lib/services/pengaduan.ts`) — contoh alur warga mengirim
  sesuatu lalu pengurus menindaklanjuti.

Yang **belum** ada: cara mengumpulkan dana **untuk satu kegiatan tertentu**
dengan target dan progres. Sekarang pengurus yang mau dananya 17 Agustus
terpaksa mencatat tiap transfer sebagai satu baris kas berkategori `DONASI`
dengan keterangan teks bebas. Akibatnya:

1. **Tidak ada target.** Warga tidak tahu kegiatan ini butuh berapa dan sudah
   terkumpul berapa. Tidak ada yang bisa ditampilkan sebagai progres.
2. **Tidak ada janji.** Warga tidak bisa menyatakan "saya ikut 200 ribu" lalu
   pengurus menandai sudah diterima. Uang yang belum masuk tidak terpisah dari
   uang yang sudah masuk.
3. **Keterangan teks bukan data.** "Donasi 17an dari Pak Budi" hanya bisa
   dijumlahkan oleh mata manusia. Tidak bisa dihitung per kegiatan.

Fitur ini menutup ketiganya: **pengurus membuka donasi untuk satu kegiatan,
warga menyatakan donasinya, pengurus memverifikasi, dan progres tampil seperti
kitabisa.com.**

## 2. Tujuan

- Ketua/Sekretaris RT bisa membuka donasi untuk satu kegiatan: judul, deskripsi,
  target rupiah, dan tenggat (opsional).
- Warga bisa menyatakan donasi ke kegiatan yang terbuka, termasuk anonim.
- Warga (dan pengurus) bisa melihat **target vs terkumpul** sebagai bilah
  progres + persentase, plus jumlah pemberi.
- Pengurus bisa memverifikasi atau menolak tiap donasi yang dinyatakan.
- Hanya donasi yang **sudah diverifikasi** yang dihitung sebagai terkumpul.

## 3. Non-goals (sadar di luar scope)

- **Payment gateway.** Tidak ada integrasi Midtrans/Xendit/QRIS. Uang berpindah
  di luar aplikasi (transfer/uang tunai); aplikasi hanya **mencatat dan
  memverifikasi**. Ini yang membuat fitur tidak butuh izin PJP dari BI.
- **Upload bukti transfer.** Repo ini tidak punya infrastruktur penyimpanan
  berkas (tidak ada multer/S3/storage; lihat §9.4). Fase 1 pakai catatan teks.
- **Donasi berulang / langganan** dan **donasi untuk lebih dari satu kegiatan
  sekaligus**.
- **Refund otomatis.** Pengembalian dana diputuskan manual (lihat §6.7).
- **Hadiah/undian untuk pemberi** (kitabisa punya; di luar kebutuhan RT).
- **Donasi dari non-warga / publik tanpa akun.** Semua pemberi harus punya akun
  di RT-nya. Membuka pintu publik berarti antispam dan verifikasi baru.

## 4. Model data

Dua tab baru. **Tidak ada kolom baru di tab `kas`** — alasannya di §9.1.

### 4.1 Tab `donasi` — kegiatan (boleh diubah)

| kolom | tipe | catatan |
|---|---|---|
| `id_donasi` | ULID | kunci |
| `judul` | string | "Donasi 17 Agustus 2026", maks 80 |
| `deskripsi` | string | maks 500, boleh kosong |
| `target` | integer | rupiah bulat > 0 |
| `tenggat` | YYYY-MM-DD | opsional (kosong = tanpa tenggat) |
| `status` | `DIBUKA` \| `DITUTUP` | |
| `rekening_tujuan` | string | teks bebas, maks 200. "BCA 1234 a/n Kas RT" |
| `kontak_penanggung_jawab` | string | maks 100 |
| `dibuat_oleh` | email | dari sesi, bukan input |
| `dibuat_pada` | ISO | |
| `diperbarui_oleh` | email | |
| `diperbarui_pada` | ISO | dipakai optimistic lock (§9.2) |

### 4.2 Tab `donasi_kontribusi` — uang (APPEND-ONLY)

| kolom | tipe | catatan |
|---|---|---|
| `id_kontribusi` | ULID | kunci |
| `id_donasi` | ULID | menunjuk kegiatan |
| `tanggal` | YYYY-MM-DD | tanggal warga menyatakan |
| `nominal` | integer | rupiah bulat > 0 |
| `nama_pemberi` | string | keterangan bebas, maks 100 |
| `tampilkan_nama` | `TRUE`/`FALSE` | FALSE = "Hamba Allah" |
| `status` | `MENUNGGU` \| `DIVERIFIKASI` \| `DITOLAK` | |
| `catatan_pemberi` | string | opsional, maks 200 |
| `catatan_pengurus` | string | alasan penolakan, maks 200 |
| `bukti_pembayaran` | string | **[FASE 2]** kosong di fase 1 |
| `storno_untuk` | ULID | kosong, atau id baris yang dikoreksi |
| `is_storno` | `TRUE`/`FALSE` | |
| `diverifikasi_oleh` | email | |
| `diverifikasi_pada` | ISO | |
| `dibuat_oleh` | email | pemberi (jejak audit selamanya) |
| `dibuat_pada` | ISO | |

### 4.3 Yang dihitung, bukan disimpan

**Tidak ada kolom `terkumpul`.** Sama alasannya seperti saldo kas
(`services/kas.ts`: *"Saldo dihitung, tidak disimpan — menyimpan saldo = sumber
ketidakcocokan dengan buku"*):

```
terkumpul(e) = Σ nominal kontribusi e
               WHERE status = DIVERIFIKASI
               AND is_storno ≠ TRUE
               AND storno_untuk = ""
```

Progres, persentase, dan sisa dihitung dari angka ini. Kalau nanti ditambah
`terkumpul_offline` (uang tunai yang tidak lewat aplikasi), ia **ikut dijumlahkan
di sini** dan wajib diberi label terpisah di UI supaya tidak terlihat sebagai
donasi warga.

## 5. Peran & hak akses

Gating mengikuti pola `api/v1/kas/route.ts` — `pengurusEfektif()` lalu
`jangkauanSah()` dari `src/lib/auth/roles.ts`. **Ditegakkan di server**, bukan
hanya disembunyikan di UI.

| Aksi | warga | sekretaris | ketua | superadmin |
|---|---|---|---|---|
| Lihat daftar & detail donasi | ✅ | ✅ | ✅ | ✅ |
| Lihat daftar pemberi | ✅ nama sesuai `tampilkan_nama` | ✅ | ✅ | ✅ |
| Buka donasi | ❌ | ✅ | ✅ | ✅ |
| Ubah donasi (judul/deskripsi/target/tenggat/rekening) | ❌ | ✅ | ✅ | ✅ |
| Tutup / buka ulang donasi | ❌ | ✅ | ✅ | ✅ |
| Setujui/menolak kontribusi | ❌ | ✅ | ✅ | ✅ |
| Menyatakan donasi | ✅ | ✅ | ✅ | ✅ |
| Koreksi kontribusi (storno) | ❌ | ✅ | ✅ | ✅ |
| Setujui kontribusi sendiri | ❌ | ❌ | ❌ | ❌ |

**Aturan terakhir itu penting**: pengurus tidak boleh memverifikasi kontribusinya
sendiri. Kalau tidak, satu orang bisa membuka donasi, menyetor, lalu
memverifikasi sendiri — dan tidak ada yang memeriksa. Ditegakkan di server
(`dibuat_oleh === diverifikasi_oleh` → 403).

**superadmin "Semua RT"**: boleh melihat agregat seperti kas, tapi untuk
**menulis** ia harus memilih satu RT dulu (tidak boleh menyetorkan atau
memverifikasi ke RT yang tidak dipilih).

## 6. Aturan bisnis

### 6.1 Target
- Integer rupiah, > 0, maks 1.000.000.000 (batas sama dengan kas).
- Boleh diubah pengurus. **Menaikkan target tidak mengubah riwayat donasi**, dan
  progres ikut menyesuaikan karena dihitung, bukan disimpan.
- Menurunkan target di bawah angka terkumpul **diizinkan** (artinya target
  terlampaui). Tidak ada larangan.

### 6.2 Satu donasi terbuka per kegiatan — tidak dibatasi
Pengurus boleh membuka beberapa donasi sekaligus. Judul boleh mirip; yang
membedakan id. Tidak ada validasi "judul unik" karena RT sering mengulang
kegiatan tahunan.

### 6.3 Tenggat
- Opsional. Kalau kosong, donasi berjalan sampai pengurus menutupnya.
- Lewat tenggat **tidak menutup otomatis** — hanya berhenti menonjol di UI.
  Uang bisa masih masuk setelah tenggat (transfer telat), dan penutupan tetap
  keputusan manusia.

### 6.4 Menyatakan donasi (jalur tulis warga)
- Nominal > 0, bulat, maks 1.000.000.000.
- Boleh **lebih dari sekali** per warga per kegiatan (RT sering menambah).
- Boleh melebihi sisa target (kelebihan tetap diterima, tidak ditolak).
- Hanya bisa ke donasi berstatus `DIBUKA`.
- **`id_rt` diisi server dari sesi**, bukan dari body. Ini kelas bug tenant:
  kalau `id_rt` diterima dari klien, warga RT A bisa menyetor ke kegiatan RT B.
- Rate limit pakai `src/lib/rate-limit.ts` (sudah ada) — cegah spam kirim.

### 6.5 Verifikasi
`MENUNGGU` → `DIVERIFIKASI` atau `DITOLAK`. Penolakan **wajib** beralasan
(`catatan_pengurus`) supaya warga tahu kenapa, bukan menghilang begitu saja.

Transisi hanya boleh dari `MENUNGGU`. Baris yang sudah `DIVERIFIKASI` atau
`DITOLAK` tidak bisa dipindah lagi — salah verifikasi dikoreksi lewat storno
(§6.7), bukan dengan mengubah baris yang sudah diverifikasi.

### 6.6 Anonim
- `tampilkan_nama = FALSE` → UI dan API menampilkan **"Hamba Allah"**.
- `nama_pemberi` tetap disimpan (walau kosong), dan **`dibuat_oleh` tetap berisi
  email pemberi**. Anonim = tidak ditampilkan, **bukan** tidak tercatat. Jejak
  audit harus tetap ada untuk pertanyaan "ini uang siapa?".
- Anonim hanya menyembunyikan nama dari daftar pemberi; pengurus tetap bisa
  melihat email saat menelusuri bila ada sengketa.

### 6.7 Koreksi (storno)
Untuk kontribusi yang salah (nominal salah masuk, ternyata bukan untuk kegiatan
ini, dsb). Menyalin pola `koreksiKas` (`services/kas.ts:163-194`):

- Baris asli **dibiarkan** di tab, ditandai `_tercoret` untuk UI (coret visual).
- Baris balik membawa `storno_untuk` = id baris asli, `is_storno = TRUE`, nominal
  sama.
- **Idempoten**: koreksi kedua atas baris yang sama ditolak. Tanpa ini, klik
  dobel menghasilkan dua baris balik dan progres berubah dari seharusnya.
- Hanya boleh pada baris `DIVERIFIKASI` yang belum punya storno. Baris
  `MENUNGGU` cukup ditolak biasa.

### 6.8 Donasi ini BUKAN buku kas RT
Lihat §9.3 untuk keputusan yang perlu diambil. Di fase 1, uang donasi hidup di
tab `donasi_kontribusi` dan **tidak muncul di `/kas`**.

## 7. API

Mengikuti pola `/api/v1/kas` (route + zod di `src/lib/schemas/donasi.ts`).

```
GET    /api/v1/donasi                     daftar + target vs terkumpul
POST   /api/v1/donasi                     buka donasi            (pengurus)
GET    /api/v1/donasi/:id                 detail + daftar pemberi
PATCH  /api/v1/donasi/:id                 ubah                   (pengurus)
POST   /api/v1/donasi/:id/tutup           tutup / buka ulang     (pengurus)
POST   /api/v1/donasi/:id/kontribusi      warga menyatakan donasi
POST   /api/v1/kontribusi/:id/verifikasi  setujui / tolak        (pengurus)
POST   /api/v1/kontribusi/:id/storno      koreksi                (pengurus)
```

Yang **tidak** dikirim ke warga: `dibuat_oleh` (email pemberi), `storno_untuk`,
`is_storno`, `_nama_rt`, `id_rt`. Pakai pola **daftar putih** seperti
`KOLOM_PUBLIK` di `services/kas.ts` — kolom baru tidak otomatis bocor; harus
didaftarkan dengan sadar.

## 8. UI

Mengikuti kebiasaan eRTe: **mobile-first, kartu yang bisa ditekan, bukan tabel di
HP.**

### 8.1 Halaman daftar donasi (`/donasi`)
- Kartu per kegiatan: judul, **bilah progres**, `Rp 3.200.000 / Rp 5.000.000`
  (**77%**), "12 pemberi", sisa hari.
- Donasi tanpa tenggat: tampilkan "Tanpa tenggat", bukan tanggal kosong.
- Donasi `DITUTUP`: kartu redup + lencana "Ditutup", tetap bisa dibuka untuk
  lihat riwayat.
- **Tombol "+ Buka Donasi" hanya muncul untuk pengurus.** Tombol di HP
  (mengambang) dan di kanan atas untuk desktop.

### 8.2 Halaman detail (`/donasi/:id`)
- Bilah progres besar + angka; target, terkumpul, sisa.
- Deskripsi, rekening tujuan (dengan tombol **salin**), kontak penanggung jawab.
- **Tombol "Saya Mau Donasi"** — membuka formulir: nominal, nama, sakelar
  "tampilkan nama saya" (mati = Hamba Allah), catatan.
- Daftar pemberi (yang sudah diverifikasi), urut terbaru, dengan lencana
  "Hamba Allah" untuk yang anonim.
- Pengurus juga melihat blok **"Menunggu verifikasi (N)"** dengan tombol
  Setujui / Tolak.

### 8.3 Halaman verifikasi (`/donasi/verifikasi`) — khusus pengurus
Bisa juga digabung ke `/verifikasi` yang sudah ada, tapi **disarankan halaman
terpisah** supaya daftar keluarga tidak tercampur daftar uang. Daftar kontribusi
`MENUNGGU` dengan tombol Setujui / Tolak + isi alasan.

### 8.4 Bahasa
Anti-jargon (kebiasaan eRTe): tidak ada kata "endpoint", "API", "gateway".
Status warga: "Menunggu dicek pengurus", "Sudah diterima", "Ditolak".

## 9. Kendala teknis & keputusan desain

### 9.1 Kenapa tab baru, bukan kolom baru di tab `kas`
Ini temuan yang menentukan bentuk fitur. Menambah kolom ke tab yang **sudah
hidup di produksi akan gagal senyap**:

- `src/lib/sheets/repo.ts` `append()` memetakan nilai dengan
  `headers.map((h) => record[h] ?? "")` — nilai untuk kolom yang tidak ada di
  baris pertama tab menjadi **string kosong tanpa error apa pun**. Data hilang,
  tidak ada yang tahu.
- `pastikanTab()` **early-return** kalau tab sudah punya isi
  (`if (grid && grid.length > 0) return;`), jadi header tab lama tidak pernah
  ditambah otomatis.

Konsekuensinya: tab `kas` harus diperlakukan beku. Fitur baru memakai tab baru.

### 9.2 Dua tab, dua sifat tulis
- `donasi` (kegiatan) — **boleh diubah**, pakai `updateBy()` dengan optimistic
  lock `diperbarui_pada` → `ConflictError` "Data diubah oleh X. Muat ulang."
- `donasi_kontribusi` (uang) — **append-only**, koreksi lewat baris balik.

Mencampur keduanya dalam satu tab berarti salah satu sifat hilang.

### 9.3 Uang donasi TERPISAH dari buku kas (DIPUTUSKAN)
**Keputusan Udi (2026-09-14): uang donasi tidak masuk buku kas.** Jadi akan ada
dua angka yang hidup berdampingan: **kas RT** dan **uang donasi**.

Konsekuensi yang wajib ditangani:

1. `/kas` **tidak lagi menggambarkan seluruh uang RT.** Ini disengaja, tapi
   pengguna tidak boleh salah paham. Karena itu:
   - Halaman `/kas` wajib menautkan ke `/donasi` sebagai jalur ke uang donasi.
   - Kartu ringkasan di `/kas` diberi keterangan bahwa uang donasi dicatat
     terpisah (bukan diam-diam tidak dihitung).
2. **Tidak ada dobel-catat.** Donasi tidak pernah menulis baris ke tab `kas`,
   jadi tidak ada risiko dua angka berbeda untuk uang yang sama.
3. **Kelebihan donasi tidak otomatis jadi saldo kas.** Kalau nanti pengurus mau
   memindahkan uang donasi ke kas, itu fitur **penyaluran manual** (opsi C) dan
   dikerjakan di fase 2.
4. Laporan penggabungan (kas + donasi) **bukan** bagian fase 1 — menampilkan satu
   angka gabungan justru menyembunyikan bahwa keduanya terpisah.

Ditolak: opsi B (otomatis masuk kas) — mencatat uang yang sama di dua tempat
membuat storno dan kelebihan harus mengoreksi dua tempat.

### 9.4 Tidak ada infrastruktur upload
Tidak ada multer/S3/storage di repo — `src/lib/sheets/client.ts` memang memegang
scope `drive.file`, tapi itu **hanya untuk membuat/mengelola spreadsheet**, bukan
untuk menyimpan berkas unggahan. Jadi bukti transfer **tidak bisa** dilampirkan
di fase 1 — kolom `bukti_pembayaran` disiapkan kosong. Kalau nanti perlu:
Drive sudah dipakai, **tapi service account-nya pernah kehabisan kuota**, jadi
jangan diasumsikan gratis dan tak terbatas.

Sementara: pemberi menulis nama pengirim + bank di `catatan_pemberi`, pengurus
mencocokkan dengan mutasi rekening.

### 9.5 Jalur tulis baru oleh warga
Ini **pertama kalinya warga menulis data keuangan**. Sebelumnya warga hanya
mengirim pengaduan & dokumen keluarga. Karena itu wajib:
- `id_rt` dari sesi, **bukan** dari body (§6.4).
- Rate limit.
- Tidak boleh memverifikasi donasinya sendiri (§5).

### 9.6 Jangan pakai ulang `canTransition` mentah-mentah
`src/lib/services/status.ts` punya mesin status dokumen keluarga
(`DRAFT → MENUNGGU → {TERVERIFIKASI, PERBAIKAN}`) termasuk alur "minta
perbaikan" yang tidak relevan untuk uang. Kontribusi donasi hanya
`MENUNGGU → {DIVERIFIKASI, DITOLAK}`. **Tulis mesin kecil sendiri** di
`schemas/donasi.ts`; memaksa satu mesin untuk dua alur berbeda membuat keduanya
sulit diubah.

## 10. Acceptance criteria

Dapat diuji otomatis (pola `services/kas.test.ts` + `api/v1/kas/route.test.ts`):

1. Warga membuka donasi → 403. Sekretaris & ketua → 201.
2. Warga menyatakan donasi → baris `MENUNGGU`; **terkumpul masih 0**.
3. Setelah pengurus verifikasi → terkumpul naik sebesar nominal itu.
4. Kontribusi `DITOLAK` → tidak pernah masuk hitungan terkumpul.
5. Penolakan tanpa `catatan_pengurus` → 400.
6. Pengurus memverifikasi kontribusinya sendiri → 403.
7. Anonim → daftar pemberi menampilkan "Hamba Allah", tapi `dibuat_oleh` terisi
   email di tab.
8. Storno → baris asli ditandai `_tercoret`, terkumpul turun; storno kedua atas
   baris yang sama → ditolak.
9. Donasi `DITUTUP` → warga tidak bisa menyatakan donasi baru (400/403).
10. Menyatakan dua kali → diizinkan, terkumpul menjumlahkan keduanya.
11. Donasi lewat tenggat → masih bisa menerima donasi (tidak menutup otomatis).
12. **Isolasi RT**: warga RT A tidak bisa menyatakan donasi ke kegiatan RT B
    walaupun mengirim `id_donasi` yang benar (id_rt dari sesi).
13. Respons ke warga **tidak** memuat `dibuat_oleh`, `storno_untuk`, `id_rt`.
14. superadmin "Semua RT" melihat agregat, tapi menulis → 403 sampai memilih RT.
15. Target > 0 dan ≤ 1 M ditegakkan di server (bukan hanya di form).

## 11. Pertanyaan terbuka

1. **§9.3 — uang donasi masuk buku kas atau tidak?** Ini yang paling menentukan.
2. **Apakah warga boleh melihat nominal donasi warga lain** atau cukup jumlah
   pemberi + nama? (Kitabisa menampilkan nominal; di RT nominal bisa jadi
   bahan perbandingan sosial.)
3. **Perlu persetujuan berlapis** (sekretaris menyetujui, ketua mengesahkan)
   atau satu pengurus cukup?
4. **Tenggat otomatis**: kalau lewat tenggat, munculkan notifikasi ke pengurus
   supaya ditutup, atau biarkan tenang?
5. **Bukti transfer** (§9.4) perlu di fase berapa?

## 12. Rencana kerja (setelah PRD disetujui)

- **Fase 1** — tab + schema + API + verifikasi + halaman daftar/detail + AC 1–15.
- **Fase 2** — penyaluran ke kas (§9.3 opsi C) + bukti transfer + notifikasi
  Telegram (kerangka sudah ada di `services/telegram.ts`).
