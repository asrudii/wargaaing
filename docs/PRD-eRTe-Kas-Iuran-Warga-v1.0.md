# PATCH SEBELUM PRD — hasil pelaksanaan Fase A + koreksi (13 Sep 2026)

Dokumen ini ditulis oleh sesi Hermes di WSL yang **sudah mengeksekusi Fase A**
atas repo `~/erte` (HEAD `00f6138`). Baca blok ini LEBIH DULU, lalu teruskan PRD.

## Status: Fase A (Kas) SUDAH DIBANGUN

| Item | Berkas |
|---|---|
| Schema + aturan kategori | `src/lib/schemas/kas.ts` |
| Service buku besar | `src/lib/services/kas.ts` (+ `kas.test.ts`, 6 case) |
| Helper tab baru | `src/lib/sheets/repo.ts` → `pastikanTab()`, `getAllOpsional()` |
| Route | `src/app/api/v1/kas/route.ts` (GET/POST), `src/app/api/v1/kas/[id]/storno/route.ts` (+ `route.test.ts`, 13 case) |
| Hook klien | `src/lib/queries/kas.ts` |
| Komponen | `src/components/kas/{kas-directory,kas-card,kas-badge,kas-catat-dialog,kas-koreksi-dialog}.tsx` |
| Halaman | `src/app/(app)/kas/page.tsx` |
| Nav | `src/components/shell/nav-items.ts` → section **Keuangan**, item `Kas Warga` |
| Rupiah | `src/lib/utils.ts` → `rupiah()` |

QA: `tsc --noEmit` = 0 error, **418/418 test (57 file)**, biome bersih pada
16 berkas baru/tersentuh (repo punya 11 temuan pra-ada, tidak bertambah).
Guard dibuktikan **menggigit** lewat mutasi: matikan `jangkauanSah` +
`pengurusEfektif` → 4 test merah.

## Koreksi atas §5.1, §6, §10 (yang berubah saat implementasi)

### 1. §5.1 — tab dibuat oleh APLIKASI, bukan manual

PRD mengasumsikan tab `kas` ada (dibuat manusia di Sheets). Fase A tidak
mengasumsikan itu: `pastikanTab(tab, headers)` mengecek tab, membuatnya bila
belum ada, lalu menulis header **sekali** (tidak pernah menimpa, supaya kolom
tidak bergeser). Hasilnya fitur tidak mati hanya karena pengurus lupa bikin
tabnya. `getAllOpsional()` membaca tab yang boleh belum ada: **hanya** error
Sheets `400 "Unable to parse range"` yang jadi `[]`; kuota/izin tetap dilempar
(kelas bug "catch menyeluruh = kegagalan menyamar jadi data kosong").

### 2. §6 — guard tenant: `jangkauanSah`, bukan `rejectIfAggregate`

Ini koreksi paling penting. §6 hanya bilang "tenant dari session/switcher
seperti route lain". Yang benar, setelah fix `00f6138` dan pelajaran `3138d33`:

- **GET `/kas`**: `pengurusEfektif(role, status)` **DAN**
  `jangkauanSah(role, idRt)`. Tanpa cek kedua, pengurus aktif yang `id_rt`-nya
  kosong (`""`/`null`) membaca buku kas **SEMUA RT** — `!idRt` di jalur agregat
  terbaca sebagai "lihat semua". Kode error `RT_BELUM_DIPILIH` (403), pesan
  bisa ditindaklanjuti.
- **POST `/kas`**: **JANGAN** pakai `rejectIfAggregate`. Guard itu membaca
  `selected_rt` kosong sebagai aggregate, sedangkan cookie itu hanya ditulis
  switcher superadmin — akun pengurus/warga tak punya, dan client tidak
  mengirim `?rt=`. Memasangnya = **menolak SEMUA orang** (persis regresi
  `3138d33` di `surat/ajukan`). Superadmin tanpa RT ditolak oleh
  `AggregateModeError` dari `withSessionTenant` → `422 RT_HARUS_DIPILIH`.
- **POST `/kas/{id}/storno`**: tenant dari **RECORD**, bukan header. Pengurus
  ber-`id_rt` → `withSessionTenant`; superadmin mode "Semua RT" →
  `findRecordPerRt("kas","id_kas",id)` lalu `runWithTenant(hit.tenant, …)`;
  record tak ada → **404 bersih**. Reuse helper yang sudah ada.

### 3. §6 — mode "Semua RT" pada GET

Superadmin tanpa `id_rt` melihat buku **gabungan lintas RT** lewat
`aggregateFlat("kas")` (tiap baris membawa `_id_rt`/`_nama_rt`), memakai
`withViewTenant(req, singleFn, aggregateFn)`. Pengurus ber-`id_rt` selalu
terkunci ke RT-nya. **Tidak** ada cek `role === "superadmin"` di route —
`withViewTenant` yang memilih cabang; menambah cek peran sendiri = titik salin
yang terlupa saat route baru ditambah.

### 4. §5.1 — kategori divalidasi per jenis, di server

`KATEGORI_KAS` memetakan jenis → kategori sah (MASUK: IURAN/DONASI/LAIN_LAIN;
KELUAR: KEGIATAN/OPERASIONAL/SOSIAL/LAIN_LAIN), ditegakkan lewat `refine` di
`kasCreateSchema`, bukan hanya dropdown di UI. Entri balik **mewarisi kategori
baris asal** meski jenisnya berlawanan (KELUAR berkategori "IURAN" sah untuk
pembatalan iuran) supaya laporan per kategori saling mengurangkan alih-alih
menumpuk di LAIN_LAIN.

### 5. §4.1 — koreksi bersifat idempoten

Koreksi kedua atas baris yang sama → `409 CONFLICT`. Tanpa ini, klik dobel
menghasilkan **dua** entri balik dan saldo berubah dari seharusnya. Pin test
khusus untuk ini (`kas.test.ts`).

### 6. §5.1 — baris yang dikoreksi DITAMPILKAN, bukan disembunyikan

Server menambahkan `_tercoret: "TRUE"` pada baris yang sudah punya entri balik.
UI mencoretnya (border putus-putus, opacity turun, teks `line-through`) tapi
**tetap ada di daftar** — itu bukti auditnya. Entri baliknya sendiri tampil
sebagai baris normal supaya angka di layar bisa dijumlahkan pembaca dan cocok
dengan saldo.

### 7. §4.1 langkah 1 — saldo sepanjang masa, filter bulan hanya untuk daftar

`?bulan=` menyaring **daftar** dan ringkasan masuk/keluar bulan itu; **saldo
selalu sepanjang masa**. Memfilter saldo per bulan membuatnya berubah-ubah dan
tak bisa dicocokkan dengan uang di tangan. Pin test ada, dan mutasinya terbukti
merah.

### 8. §7.1 + §10 Fase C — akses warga lewat ENDPOINT TERPISAH (sudah jalan)

Fase A melayani **pengurus saja**: `warga` → 403 di GET/POST/storno, halaman
`/kas` merender pesan izin. Fase C membukanya lewat jalur sendiri
(`/api/v1/kas/publik` + `/kas-saya`) dan buku RW lewat `/api/v1/kas/rw` +
`/kas-rw` — **bukan** dengan melonggarkan guard di endpoint pengurus. Alasannya bukan menunda transparansi, tapi bentuk
respons: jalur warga (`/kas/publik`, `/kas-saya`, `/kas-rw`) membuang kolom
operasional (`dibuat_oleh`, `ref_id_iuran`, `storno_untuk`) dan itu **endpoint
terpisah**, bukan guard yang dilonggarkan di endpoint pengurus. Guard peran di
route dan di halaman sudah mencerminkan batas itu — menyembunyikan menu saja
bukan kontrol akses.

### 8b. §11.4 + §12.2 — peran `rw` kini NYATA, dan berbeda dari dugaan awal

Fase C dulu ditulis "fase ini cukup `superadmin` + `warga` + pengurus RT,
role `rw` menyusul". Sekarang `rw` ada (`Role = warga | sekretaris | ketua |
rw | superadmin`) dan aturannya lebih tajam dari catatan awal:

- **`rw` melihat DUA buku**: kas RT **dalam wilayah RW-nya** (tab per-RT di
  `/kas-rw`) **dan** buku RW gabungan wilayahnya. Warga hanya buku RT-nya
  sendiri; pengurus RT hanya RT-nya.
  Pagar yang tak boleh dilonggarkan: **`rw` TIDAK melihat RT milik RW lain.**
  "RW" di eRTe bukan entitas, ia kolom string di registry — jadi cakupan RW =
  himpunan RT yang berbagi nilai `rw` yang sama. Nilai itu ditentukan SERVER
  dari akun yang login, **tidak pernah** dari `?rw=`/`?id_rt=` klien: kalau
  dari klien, akun RW 03 cukup mengirim `?rw=04` dan pagarnya hilang.
  Tanpa wilayah RW yang cocok → `403 RW_TAK_TERDEFINISI`, **bukan** jatuh ke
  "lihat semua RT" (fail-closed).
- **`rw` TIDAK melihat buku RT tetangga lewat jalur warga.** `/api/v1/kas/publik`
  mengunci tenant dari SESI, jadi rw pun ditolak di sana (403) — jalurnya
  `/api/v1/kas/rw`.
- **`rw` org-wide seperti superadmin**: tanpa `id_rt`, dan **tidak** digerbang
  form RT+nama. Menggerbangnya memaksanya memilih satu RT, dan
  `setKlaimIdentitas` akan MENYIMPAN `id_rt` palsu ke barisnya — lebih buruk
  dari masalah yang hendak dicegah. Penjagaan rw-belum-aktif ada di rute
  (403), bukan di gerbang.
- **`rw` tak boleh menulis apa pun** dan tak boleh memakai fitur per-warga
  (surat saya/ajukan/cetak, data KK sendiri) — ia tak punya KK maupun RT.
  Dijaga `bolehFiturWarga()` di rute, bukan dengan menyembunyikan menu.

### 8c. PRD Role RW §10 Fase 3 & 4 — `rw` pengawas, bukan pengelola

Setelah `rw` ada, PRD Role RW menuntut dua halaman lagi, dan keduanya
**LIHAT SAJA** — bukan sekadar tombolnya disembunyikan:

- `/akun` (Fase 3) — akun RT di wilayah RW-nya. Tanpa pemilih peran, tanpa
  pemilih RT, tanpa tombol setujui/tolak/nonaktifkan/hapus.
- `/rt` (Fase 4) — daftar RT wilayahnya. Tanpa tambah/edit/nonaktifkan.

Yang menegakkan bukan UI. Tiga handler di `users/route.ts` (`GET`, `PATCH`,
`DELETE`) dulu memakai **satu guard yang sama**. Menambahkan `rw` ke
`BOLEH_KELOLA_AKUN` supaya `GET` terbuka akan **ikut membuka `PATCH` dan
`DELETE`** — `rw` bisa menyetujui akun, mengubah peran, dan menghapus akun.
Karena itu izin lihat diberi nama sendiri, `bolehLihatAkunEfektif()`, dan
`rw` masuk ke sana — **tidak** ke `BOLEH_KELOLA_AKUN`.

Bentuk kegagalan ini bukan hipotesis di repo ini: `PATCH /api/v1/registrasi`
pernah bocor dengan pola yang persis sama.

Cakupan barisnya juga bukan `dalamJangkauan`: `rw` tak punya `id_rt`, dan
pembaca `id_rt` kosong di fungsi itu berarti "pengelola aplikasi" = semua RT.
Jadi cakupan `rw` dihitung dari himpunan `id_rt` yang berbagi nilai `rw`
akunnya (`idRtDalamRw`), dan daftar kosong diperlakukan **fail-closed** —
403 `RW_TAK_TERDEFINISI`, bukan "lihat semua".

Satu jebakan yang ikut ditutup: daftar `rt` di respons `/api/v1/users` adalah
pemilih pemindahan akun antar-RT (hak pengelola aplikasi). Karena akun `rw`
memanggil dengan `aktorIdRt` kosong, penjagaan lama (`aktorIdRt ? [] :
listTenants()`) justru mengirim **seluruh registry** — membocorkan nama RT
tetangga walau UI-nya tak merender pemilih itu.

### 8d. Label wilayah `rw` bukan "Semua RT" (PRD Role RW §9 no.13)

`wilayahSesi` awalnya melaporkan `rw` sebagai "Semua RT" — label pengelola
aplikasi. Akun RW yang membacanya akan menyimpulkan ia mengawasi semua RW,
padahal cakupannya satu wilayah: label yang salah menghasilkan pemahaman
kewenangan yang salah, dan itu bug kelas yang sama dengan "Superadmin · RT 02 /
RW 03" yang pernah terjadi. Sekarang labelnya memakai nilai `rw` akun, dan
`selected_rt` (switcher milik superadmin) sengaja tidak membelokkannya.

### 9. §5.3 — belum ada, dan sengaja

Fase A tidak menyentuh `pengaturan_kas`: tanpa modul iuran, nominal tak punya
pembaca. Ia lahir bersama Fase B (PRD §5.3 tetap berlaku apa adanya).

### 10. §6 — GET `/api/v1/kas` dapat filter kategori/jenis/rentang (2026-09-23)

Permintaan Udi: "yang sekarang udah bagus cuman butuh itu aja buat improve".
Filter ditambah sebagai **saringan baca** — nol perubahan model data, tab `kas`
tetap apa adanya.

| Param | Bentuk | Catatan |
|---|---|---|
| `bulan` | `YYYY-MM` | seperti dulu: singkatan rentang sebulan penuh |
| `dari` / `sampai` | `YYYY-MM-DD` | inklusif, rentang bebas (mis. "kas 1–15", lintas bulan) |
| `jenis` | `MASUK` / `KELUAR` | |
| `kategori` | salah satu `KATEGORI_KAS` | |

Keputusan yang mengikat:

- **Saldo tidak pernah tersaring** (§4.1 langkah 1 tetap). `masuk`/`keluar`
  MENGIKUTI saringan, supaya angka di kartu cocok dengan baris yang terlihat.
- **Rentang menang atas `bulan`.** Dua kontrol di UI yang sama; mengiris
  keduanya gampang menghasilkan buku kosong yang membingungkan.
- **Nilai tak sah dibuang, bukan 422.** Filter cuma menyaring tampilan;
  tanggal ngawur tidak boleh mengganti buku dengan layar galat. `bulan` ikut
  divalidasi bentuknya — `?bulan=agustus` dulu jadi rentang "agustus-01".."agustus-31"
  yang tak pernah cocok, dan buku tampak kosong.
- **Kategori tak dikenal = `LAIN_LAIN`**, sama seperti label di kartu.
- **`?rt=` bukan filter**, ia cakupan yang ditentukan server dari akun.
- Tiga route kas (pengurus, `/kas/publik`, `/kas/rw`) memakai pembaca filter
  yang sama; nama parameternya satu konstanta `KAS_FILTER_PARAMS`.
- UI: satu tombol popover (pola §7) + pil saringan aktif yang bisa dilepas.
  Penggeser bulan disembunyikan saat rentang tanggal dipakai.

Nama parameter `bulan`/`dari`/`sampai`/`jenis`/`kategori` adalah kontrak publik
(bisa dibagikan sebagai URL) — mengubahnya = perubahan yang memutus tautan.

## Koreksi §9 Risiko — satu risiko sudah tertutup sejak Fase A

Baris risiko "Dua pengurus mencatat bersamaan → baris dobel / overwrite"
**tidak berlaku untuk kas**. Buku kas append-only: tiap catat = satu `append()`
baris baru dengan `id_kas` ULID sendiri, tak ada read-modify-write yang bisa
saling menimpa. Optimistic-lock `diperbarui_pada` **tidak dipakai di kas** —
memasangnya justru salah, karena tak ada versi baris yang perlu dijaga.
Lock itu tetap relevan untuk Fase B (`iuran`: baris status berubah).

Temuan tambahan: `pastikanTab` memoize per-instance. Tanpa itu tiap penulisan
menambah satu read, sedangkan kuota Sheets proyek ini 60 read/menit — kelas bug
yang sudah pernah membuat daftar tampil kosong tanpa pesan.

## Yang BELUM dikerjakan (Fase B/C)

Fase B (iuran, `pengaturan_kas`, laporan) dan Fase C (transparansi warga)
belum dimulai. `catatKasIuran()` dan `tautkanKas()` **tidak** ditulis di Fase A
— jangan cari keduanya. Entri kas dari pembayaran iuran akan lewat satu fungsi
baru di `services/kas.ts` supaya tab `kas` tetap satu-satunya penulis buku
besar (§3).

---

# PRD eRTe — Kas Warga & Iuran Warga (v1.0)

Status: Draft untuk review Udi
Tanggal: 2026-09-09

## 1. Ringkasan Eksekutif

Dua fitur keuangan untuk pengurus RT di eRTe:

- **Kas Warga** — pembukuan arus kas RT: pemasukan, pengeluaran, saldo.
- **Iuran Warga** — tagihan iuran bulanan per KK, pencatatan pembayaran, dan
  tunggakan.

Keduanya dipisah tapi bertemu di satu tempat: pembayaran iuran otomatis
tercatat sebagai pemasukan di Kas Warga. Pengurus hari ini mencatat di buku
tulis / Excel pribadi — tidak ada jejak, tidak bisa diaudit, buku kas sering
tinggal di rumah bendahara. eRTe sudah jadi tempat data RT (warga, KK, surat,
pengaduan) — kas & iuran adalah data yang paling sering dilihat warga tapi satu
satunya yang belum ada.

Fitur ini **dua sisi**: pengurus mencatat (Ketua/Sekretaris), warga melihat
(read-only) — **transparansi adalah tujuan utama**, bukan bonus. Warga bisa
lihat kas RT-nya sendiri, **hanya RT-nya sendiri** — bukan RT tetangga.
Buku **RW** (gabungan RT dalam satu wilayah RW) berdiri sebagai buku kedua dan
hanya untuk pengurus RW + superadmin (§7.3, keputusan Udi 2026-09-13). Detail tagihan
iuran per KK tetap pengurus-only — tunggakan tetangga bukan urusan warga lain
(§7).

## 2. Masalah yang Diselesaikan

1. **Buku kas tidak transparan antar-pengurus.** Sekretaris mencatat, Ketua
   tidak melihat real-time; pergantian bendahara = riwayat hilang.
2. **Iuran manual = tunggakan tidak terpantau.** Tidak ada yang tahu KK mana
   yang belum bayar bulan ini tanpa lelah-lelah cocokkan buku.
3. **Laporan bulanan RW/Kelurahan dibuat ulang dari nol** setiap bulan.
4. eRTe sudah punya data master (KK + warga aktif) — basis tagihan iuran
   tinggal dipakai, tidak perlu input ulang.

## 3. Keputusan Desain

- **Dua tab Sheets terpisah (`kas` dan `iuran`), bukan satu.** Transaksi kas
  (buku besar) dan tagihan iuran (buku tagihan) punya siklus hidup beda: kas
  append-only (transaksi tak dihapus, cuma dikoreksi lewat entri baru),
  iuran upsert per bulan per KK (status berubah BAYAR/BELOM). Menggabungkan =
  query & audit jadi rumit.
- **Kas = append-only, koreksi via entri balik (storno).** Prinsip pembukuan
  sungguhan: uang yang sudah tercatat masuk/keluar tidak dihapus dari buku —
  kesalahan dikoreksi entri lawan dengan keterangan. Melindungi dari "salin
  data" diam-diam; audit_log tetap bisa menunjuk entri koreksi.
- **Satu jenis iuran di fase ini (iuran bulanan per KK).** Bukan per-warga,
  bukan iuran keamanan+SPL terpisah. RT Dayamekar satu nominal flat per KK
  per bulan. Nominal diatur pengurus (default Rp 25.000, bisa diubah —
  berlaku dari bulan berikutnya, retroaktif tidak diizinkan).
- **Pembayaran iuran = entri kas otomatis.** Saat menandai KK "bayar",
  sistem menulis baris `kas` bertipe MASUK kategori IURAN + link `id_iuran`.
  Hapus koreksi iuran → entri kas ikut dikoreksi (storno). Satu sumber
  kebenaran untuk uang: tab `kas`.
- **Tidak ada uang sungguhan di app.** eRTe mencatat, bukan memproses —
  tidak ada payment gateway, QRIS, saldo digital. Uang tetap lewat bendahara/
  transfer manual; yang disimpan adalah catatan pembayarannya. (Non-goal
  besar: menjadi fintech RT.)
- **Periode = bulan kalender (YYYY-MM).** Sederhana, cocok kebiasaan buku
  kas RT, dan gampang dipakai buat laporan bulanan RW.
- **Role: Ketua + Sekretaris + Superadmin** boleh tulis. `warga` tidak punya
  akses apa pun di fase ini. (Ketua RT yang bukan superadmin melihat RT-nya
  sendiri; superadmin mode aggregate seperti biasa.)
- **Nominal & daftar iuran per RT, bukan global.** Tab `iuran` hidup di
  spreadsheet RT masing-masing (pola multi-tenant yang sudah berlaku —
  `runWithTenant`); superadmin mode "Semua RT" cukup baca (aggregateFlat),
  tidak bisa mencampur tulisan.

## 4. Alur Pengguna

### 4.1 Pengurus — catat transaksi kas

1. `/kas` → daftar transaksi bulan berjalan (terbaru dulu) + kartu ringkasan:
   Masuk, Keluar, Saldo (saldo = total sepanjang masa, bukan bulan ini).
2. Tombol "+ Catat" → form modal/bottom-sheet: jenis (Masuk/Keluar), tanggal
   (default hari ini), kategori, nominal (angka, format ribuan otomatis),
   keterangan.
3. Submit → baris baru, langsung muncul. Tidak ada approval — pengurus yang
   sama yang pegang buku.
4. Salah catat → tombol "Koreksi" pada baris → app membuat entri balik
   (jenis terbalik, nominal sama, keterangan otomatis "Koreksi: {ket} lama")
   + boleh langsung mengisi entri pengganti yang benar. Baris asli tetap ada,
   tercoret visual (strikethrough di UI).

### 4.2 Pengurus — iuran bulanan

1. `/iuran` → pilih bulan (default bulan berjalan). Tampil: kartu ringkasan
   (Sudah bayar / Belum / Persentase) + daftar KK (kartu tap-able di HP,
   tabel di desktop).
2. Generate tagihan: pertama kali buka bulan yang belum ada tagihannya,
   app menawarkan "Buat tagihan untuk {bulan}" → server membuat 1 baris
   iuran per KK aktif (status `BELUM_BAYAR`, nominal = setting berjalan).
   KK yang sudah non-aktif tidak digenerate.
3. Klik KK → panel pembayaran: nominal, tanggal bayar (default hari ini),
   metode (Tunai/Transfer), keterangan. Simpan → status jadi `BAYAR` +
   entri kas otomatis (§3).
4. Salah tandai bayar → "Batalkan pembayaran" → status kembali
   `BELUM_BAYAR` + entri kas storno otomatis (§3).
5. Bulan berjalan vs lampau: bulan lampau boleh di-backfill (realistis —
   bendahara mencatat telat), tapi entri tetap bertanggal saat itu.

### 4.3 Laporan

1. `/kas/laporan` (dari menu `/kas`) → pilih rentang bulan.
2. Tampil: rekap per kategori (masuk & keluar), total, saldo akhir, rincian
   transaksi, ringkasan iuran (target vs terkumpul vs tunggakan) untuk
   bulan-bulan dalam rentang.
3. Tombol "Bagikan PDF" — pakai print-to-PDF browser (media print CSS),
   bukan generate file server-side. Cukup untuk dikirim ke grup pengurus.

## 5. Model Data (tab Sheets per spreadsheet RT)

Row 1 header, resolve by header name (pola §6 PRD Data-Warga). Semua ID ULID.

### 5.1 Tab `kas`

| Kolom | Tipe | Wajib | Catatan |
|---|---|:-:|---|
| `id_kas` | ULID | ✅ | PK |
| `tanggal` | date | ✅ | ISO YYYY-MM-DD. Boleh backfill. |
| `jenis` | enum | ✅ | `MASUK` / `KELUAR` |
| `kategori` | enum | ✅ | MASUK: IURAN / DONASI / LAIN_LAIN. KELUAR: KEGIATAN / OPERASIONAL / SOSIAL / LAIN_LAIN |
| `nominal` | int | ✅ | Rupiah bulat, > 0. Disimpan tanpa titik. |
| `keterangan` | string | ✅ | Max ~200 char |
| `ref_id_iuran` | ULID | | Link ke baris iuran bila berasal dari pembayaran iuran |
| `storno_untuk` | ULID | | ID entri yang dikoreksi bila ini entri balik |
| `is_storno` | bool | ✅ | TRUE = entri koreksi (UI: hijau/biru, bukan coret) |
| `dibuat_oleh` / `dibuat_pada` | | ✅ | |

**Saldo dihitung**, bukan disimpan: sum(MASUK) − sum(KELUAR) atas semua
baris is_storno-independent (entri balik ikut dihitung, entri yang
dikoreksinya juga tetap). Simpan saldo di sheet = sumber ketidakcocokan.

### 5.2 Tab `iuran`

| Kolom | Tipe | Wajib | Catatan |
|---|---|:-:|---|
| `id_iuran` | ULID | ✅ | PK |
| `periode` | YYYY-MM | ✅ | Bulan tagihan. Unik bersama id_keluarga. |
| `id_keluarga` | ULID | ✅ | FK → keluarga. Snapshot `no_kk` + `nama_kepala_keluarga` (denormalisasi, biar daftar tak perlu join). |
| `nominal` | int | ✅ | Snapshot nominal saat generate (setting boleh berubah antar bulan). |
| `status` | enum | ✅ | `BELUM_BAYAR` / `BAYAR` |
| `tanggal_bayar` | date | | Kosong bila belum bayar |
| `metode` | enum | | TUNAI / TRANSFER |
| `dibayar_oleh` | string | | Nama penerima (pengurus yang mencatat), bukan nama warga |
| `id_kas` | ULID | | Link balik ke entri kas otomatis |
| `dibuat_oleh` / `dibuat_pada` / `diperbarui_oleh` / `diperbarui_pada` | | ✅ | |

### 5.3 Tab `pengaturan_kas` (KV kecil, atau tambahan tab `pengaturan`)

- `iuran_nominal` — nominal iuran bulanan, **di-set pengurus** lewat UI
  (default awal 25000). Perubahan berlaku dari bulan berikutnya — tagihan
  bulan berjalan yang sudah digenerate tidak ikut berubah (snapshot §5.2).
- `iuran_nominal_sejak` — YYYY-MM, nominal berlaku mulai periode ini

### 5.4 Derivasi & jaga-jaga

- `periode` + `id_keluarga` unik di `iuran` — generate idempoten (menekan
  "buat tagihan" dua kali tidak menduplikasi).
- Hapus KK (soft delete) → tagihan bulan depan otomatis tak digenerate;
  tagihan lampau tetap (sejarah).
- Validasi Zod `src/lib/schemas/kas.ts` + `iuran.ts`, pola schema yang ada.

## 6. Endpoint

Semua butuh login pengurus (Ketua/Sekretaris/Superadmin). Tenant dari
session/switcher seperti route lain — warga tidak punya akses.

**Kas:**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/kas?bulan=YYYY-MM` | Daftar + ringkasan bulan & saldo. Filter tambahan (koreksi §10): `dari`, `sampai`, `jenis`, `kategori` |
| POST | `/api/v1/kas` | Catat transaksi |
| POST | `/api/v1/kas/{id}/storno` | Entri balik (+ opsional pengganti) |

**Iuran:**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/iuran?periode=YYYY-MM` | Daftar tagihan + ringkasan; auto-tawarkan generate bila kosong |
| POST | `/api/v1/iuran/generate` | Buat tagihan 1 bulan (idempoten) |
| POST | `/api/v1/iuran/{id}/bayar` | Tandai bayar + entri kas otomatis |
| POST | `/api/v1/iuran/{id}/batal` | Batalkan bayar + storno kas |
| GET/PUT | `/api/v1/pengaturan-kas` | Nominal iuran (pengurus) |

**Warga (login, read-only):**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/kas/publik?rt={slug}` | Rekap kas RT sendiri: saldo, total masuk/keluar, daftar transaksi (kategori + nominal + tanggal, tanpa nama penerima) |
| GET | `/api/v1/kas/rw` | Rekap gabungan **RT dalam satu wilayah RW** + tab per-RT, disaring server dari akun (bukan query). **Pengurus RW + superadmin saja** (403 untuk warga & pengurus RT; `403 RW_TAK_TERDEFINISI` bila wilayah rw tak terdefinisi) |

Warga read-only melihat **ringkasan + daftar transaksi yang sama dengan yang
dilihat pengurus** (minus kolom operasional seperti `dibuat_oleh`), bukan
versi air-minum: transparansi yang dicoret-coret bukan transparansi.


Catatan desain: aksi bayar/batal/storno pakai POST sub-action (bukan PATCH
status) karena semuanya transaksi multi-baris (iuran + kas) — satu endpoint =
satu unit kerja atomik yang jelas, tidak lewat PATCH field langsung.

## 7. UX — preferensi yang sudah berlaku

- Mobile-first: kartu tap-able, bukan tabel; desktop dapat tabel padat.
- Filter bulan = 1 tombol popover (pola filter yang sudah ada).
- Saldo besar di atas, nominal rata kanan tabular-nums.
- Format Rupiah: `Rp25.000` (Intl.NumberFormat id-ID, tanpa desimal).
- Iuran: progress bar sederhana (sudah/belum bayar), warna destructive
  untuk tunggakan ≥2 bulan beruntun.
- Anti-jargon: "Catat uang masuk/keluar", bukan "buat jurnal entri".

### 7.1 Halaman warga (transparansi)

| Path | Untuk | Isi |
|---|---|---|
| `/kas-saya` | Warga login | Kas RT sendiri: kartu saldo/masuk/keluar + daftar transaksi |
| `/kas-rw` | **Pengurus RW + superadmin saja** | Tab per-RT (diturunkan dari respons API yang sudah tersaring) + gabungan RW |

Kedua halaman read-only, tanpa tombol tulis sama sekali. Pilih RT di `/kas-rw`
pakai popover filter 1 tombol — bukan bottom nav baru (batas 4 item tetap).

`/kas-saya` untuk **warga** (buku RT sendiri, tenant dari sesi). `/kas-rw` untuk
**pengurus RW + superadmin** — warga dan pengurus RT diarahkan ke buku RT-nya:
rekap lintas-RT bukan versi "lebih lengkap" dari kas RT, scope-nya beda dan
bukan hak mereka.


## 8. Non-goals fase ini

- **Detail tagihan iuran per-KK untuk warga** — status bayar/belum bayar
  tetangga adalah data pribadi yang memicu konflik sosial. Warga melihat kas
  (uang masuk/keluar RT) + rekap iuran agregat (target vs terkumpul), bukan
  baris per-KK.
- Payment gateway / QRIS / saldo digital — catatan saja, bukan kas digital.
- Multi-jenis iuran (keamanan, SPL, sampah terpisah) — satu iuran flat dulu;
  kalau RT minta, `kategori_iuran` tinggal ditambah di tab.
- Iuran per-warga (bukan per-KK) — KK adalah unit keuangan RT.
- Kuitansi cetak otomatis — bisa menyusul (print CSS per baris iuran).
- Ekspor Excel — laporan PDF dulu (print CSS); ekspor CSV murah kalau minta.

## 9. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Dua pengurus mencatat bersamaan (Ketua HP, Sekretaris laptop) | Baris dobel / overwrite | Optimistic-lock `diperbarui_pada` seperti route keluarga; write Sheets per-row, bukan batch rewrite |
| Generate tagihan bulan sama dua kali | Tagihan dobel | Idempoten per (periode, id_keluarga) — generate melewati yang sudah ada |
| Batalkan bayar gagal setelah entri kas dibuat | Kas & iuran tidak sinkron | Satu endpoint satu unit kerja; batal = storno kas + balikkan status, gagal → tampil error, user coba lagi (idempoten) |
| Nominal iuran berubah di tengah bulan | Ambigu nominal tagihan | Snapshot nominal per baris iuran saat generate (§5.2) |
| Sheets rate limit saat generate ratusan baris | Timeout | appendRows sekali batch (sudah ada di repo.ts), maxDuration 60 |

## 10. Rencana Rilis

Dua fase kecil, satu PR masing-masing:

**Fase A — Kas (dulu, fondasi):**
1. Tab `kas` + schema Zod + service (`src/lib/services/kas.ts`)
2. Endpoint kas (GET/POST/storno) + test service (pola *.test.ts yang ada)
3. Halaman `/kas` (daftar + ringkasan + form catat + koreksi)
4. Masuk nav pengurus (sidebar + home grid)

**Fase B — Iuran (butuh tabel kas siap):**
1. Tab `iuran` + `pengaturan_kas` + schema + service
2. Endpoint iuran (generate/bayar/batal) — bayar menulis kas
3. Halaman `/iuran` + setting nominal
4. Laporan gabungan `/kas/laporan`

**Definisi selesai:** `next build` exit 0, tsc 0 error, vitest lulus,
uji nyata di browser live (pola definisi PRD Testimoni). Data uji pakai KK
dummy — jangan sentuh spreadsheet produksi sebelum backup manual tab baru.

**Fase C — Transparansi warga (setelah A+B stabil):**
1. Endpoint publik kas (`/kas/publik`) — reuse service yang sudah ada,
   kurangi kolom operasional. Tenant dari SESI, bukan query: warga tak boleh
   memilih RT.
2. Endpoint buku RW (`/kas/rw`) — rekap gabungan + tab per-RT, **hanya rw +
   superadmin**.
3. Halaman `/kas-saya` (warga) + `/kas-rw` (rw/superadmin, **cakupan per wilayah
   RW**), read-only,
   mobile-first.
4. Link dari home menu grid (bukan bottom nav — batas 4 tetap): warga → `/kas-saya`,
   rw → `/kas-rw`.

## 11. Keputusan Udi (2026-09-09)

1. **Nominal iuran** — di-set pengurus lewat UI, bukan konstanta (§5.3).
2. **Kategori kas** — daftar §5.1 cukup untuk sekarang.
3. **Laporan PDF** — skip dulu; halaman laporan tetap dibuat, tombol
   bagikan menyusul.
4. **Transparansi = tujuan utama** — semua warga login bisa lihat kas RT
   **sendiri**. Rekap **gabungan RW** (RT dalam wilayah RW itu) untuk **pengurus RW +
   superadmin saja** (keputusan Udi 2026-09-13: "gabungan untuk rw dan
   superadmin saja"). Warga melihat buku RT-nya sendiri, bukan RT tetangga —
   "harus per RT".

## 12. Yang Terbuka (sisanya)

1. Nominal awal default Rp 25.000 — tinggal ganti di UI pengaturan kas.
2. Fase 2: halaman iuran warga ("iuran saya" — status bayar KK sendiri saja).
   Role `rw` eksplisit **sudah dikerjakan** (lihat §8b) — sisa fase ini tinggal
   halaman iuran.

