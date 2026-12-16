# PRD: Role RW (Pengurus Rukun Warga)

Status: Draft untuk review Udi
Tanggal: 2026-09-14
Bergantung pada: PRD eRTe Manajemen Akun RT v1.0 (§5.2 Ketua/Sekretaris), modul Kas & Donasi
Cakupan: dokumen ini **hanya desain**. Tidak ada kode yang ditulis sebelum PRD disetujui.

## 1. Premis yang harus dibaca lebih dulu

**RW belum ada sebagai entitas di eRTe.** Yang ada sekarang:

- `Role = "warga" | "sekretaris" | "ketua" | "superadmin"` (`src/lib/auth/index.ts:10`)
- Registry RT punya kolom **`rw`** — string bebas, mis. `"03"` (`src/lib/tenant/registry.ts:11`)
- Wilayah ditampilkan sebagai `RT 01 / RW 03` (`labelWilayah`, `src/lib/tenant/wilayah.ts`)

Jadi "RW" di PRD ini berarti: **sekumpulan RT yang berbagi nilai kolom `rw` yang sama**.
Bukan tabel `rw`, bukan entitas ber-ID. Konsekuensinya dibahas di §4.

Kalau kamu maksud RW sebagai entitas sungguhan (punya kas RW sendiri, punya pengurus
RW, bisa punya banyak kelurahan), itu pekerjaan berbeda dan lebih besar — bilang, karena
PRD ini mengambil jalur yang lebih murah.

## 2. Masalah utama: pagar "Semua RT" BUKAN pagar RW

Mode "Semua RT" yang ada sekarang menggabung **seluruh** RT di registry, tanpa peduli
`rw`. Kalau RW 03 berisi RT 01, 02, dan 05, sementara kelurahan yang sama juga punya
RW 04 dan RW 07, maka role RW yang memakai mode agregat itu **melihat RT di luar
wilayahnya**.

Ini pelanggaran pagar dengan bentuk yang sama seperti kebocoran warga-lintas-RT yang
sudah pernah ditutup. Jadi:

**Mode agregat untuk role RW wajib disaring `rw`. `aggregateFlat` tidak boleh dipakai
apa adanya.**

Ini juga menentukan satu hal yang tidak bisa ditawar: **nilai `rw` yang dipakai untuk
menyaring tidak boleh datang dari klien.** Kalau diambil dari `?rw=` atau body, akun RW
03 cukup mengirim `?rw=04` dan pagarnya hilang. Nilai itu harus ditentukan di server dari
akun yang login, dengan daftar RT dari `listTenants()` sebagai rujukan.

## 3. Definisi role

Tambah satu nilai ke union `Role` → `"warga" | "sekretaris" | "ketua" | "rw" | "superadmin"`.

Sifat akun RW:

- **Tidak punya `id_rt`.** Dia tidak terikat satu RT; wilayahnya `rw`. Sama seperti
  superadmin yang tidak terikat RT — dan itu justru sumber sebagian besar kendala di §6.
- **Bukan pengurus RT.** Tidak mewarisi kewenangan Ketua/Sekretaris hanya karena bisa
  melihat data RT anggotanya. Lihat §4.
- **Status akun tetap berlaku.** `pengurusEfektif`-style: akun RW yang belum `aktif`
  tidak berhak apa pun. Aturan peran-efektif yang sudah ada dipakai utuh.

## 4. Model kewenangan

| Kemampuan | warga | sekretaris | ketua | **rw** | superadmin |
|---|---|---|---|---|---|
| Register & keluarga RT sendiri | — | RT-nya | RT-nya | — | semua RT |
| Lihat agregat lintas RT | ✗ | ✗ | ✗ | **hanya RW sendiri** | semua RW |
| Setujui / tolak registrasi | ✗ | RT-nya | RT-nya | **✗** | ✓ |
| Ubah peran warga | ✗ | ✗ | warga↔sekretaris | **✗** | ✓ |
| Manajemen Akun | ✗ | RT-nya, kelola | RT-nya, kelola | **lihat saja, dalam RW** | penuh |
| Buat / ubah / nonaktifkan RT (registry) | ✗ | ✗ | ✗ | **✗** | ✓ |
| Setelan AI | ✗ | ✗ | ✗ | **✗** | ✓ |
| Kas | baca RT sendiri | RT-nya | RT-nya | lihat, **lihat §8 no.2** | semua |
| Donasi | berdonasi | kelola RT | kelola RT | lihat | semua |

Yang **tidak** boleh dilakukan role RW, dan ini disengaja: menyetujui akun, mengubah
peran, membuat RT, mengubah setelan. RW adalah **pengawas**, bukan pengelola. Kalau RW
bisa menyetujui akun, RT kehilangan otonominya — dan itu masalah yang sama yang
diselesaikan oleh pemisahan `BOLEH_APPROVE` dari `BOLEH_KELOLA_AKUN`.

## 5. Manajemen Akun: LIHAT SAJA

Ini permintaan eksplisitmu, dan ini bagian yang paling gampang salah.

**"{sama seperti superadmin} tapi management akunnya cuma bisa lihat aja."**

### 5.1 Titik penegakan (dari kode nyata)

Handler di `src/app/api/v1/users/route.ts`:

| Handler | Guard sekarang | Untuk `rw` |
|---|---|---|
| `GET` (daftar akun) | `bolehKelolaAkunEfektif` (:89) | **boleh — dalam RW** |
| `PATCH` (ubah status/peran) | `bolehKelolaAkunEfektif` (:121) | **wajib 403** |
| `DELETE` (hapus akun) | `bolehKelolaAkunEfektif` (:292) | **wajib 403** |

Catatan koreksi: DELETE **bukan** pintu superadmin saja — komentarnya di kode menyebut
"Superadmin hapus siapa saja; Ketua/Sekretaris hanya WARGA RT-nya". Jadi tiga handler,
satu guard.

### 5.2 Jebakan utamanya

Guard `GET`, `PATCH`, dan `DELETE` **memakai pemeriksa yang sama**,
`bolehKelolaAkunEfektif` — dipanggil di tiga tempat (`users/route.ts:89`, `:121`, `:292`).

Artinya: kalau `rw` ditambahkan ke `BOLEH_KELOLA_AKUN` supaya `GET` terbuka, maka
**`PATCH` dan `DELETE` ikut terbuka** — role RW bisa menyetujui akun, menonaktifkan
warga, mengubah peran, dan menghapus akun. Tombol yang dihilangkan di UI tidak menolong;
UI bisa dilewati, dan server yang menentukan.

Ini bukan hipotesis. Bentuk kegagalan yang sama sudah pernah terjadi di repo ini pada
`PATCH /api/v1/registrasi`: satu guard yang dipakai bersama membuat sebuah pintu terbuka
diam-diam, dan hanya ketahuan setelah diaudit.

### 5.3 Yang direkomendasikan

**Jangan** menambahkan `rw` ke `BOLEH_KELOLA_AKUN`. Buat dua izin terpisah, dua nama,
untuk dua route berbeda:

- `bolehLihatAkun(role)` — dipakai `GET`
- `bolehKelolaAkunEfektif(role, status)` — **tetap apa adanya**, dipakai `PATCH`

Ini bukan birokrasi nama. Repo ini sudah pernah membayar kesalahan ini: komentar di
`roles.ts` menyebut `BOLEH_APPROVE` dan `BOLEH_KELOLA_AKUN` sengaja dipisah supaya
"aturan field per aktor gampang terlupa saat guard disalin". Role RW adalah kasus
ketiga yang persis sama.

### 5.4 Cakupan baris

`rw` tak punya `id_rt`, jadi `dalamJangkauan` yang sekarang tak berlaku. Cakupannya:
**akun yang `id_rt`-nya termasuk RT dengan `rw` sama**. Akun tanpa RT (mis. pendaftar
yang belum diklaim) hanya terlihat superadmin — sama seperti aturan yang sudah berlaku.

### 5.5 UI

Halaman `/akun` untuk role RW: kolom aksi tidak dirender, tidak ada pemilih peran, tidak
ada pemilih RT, tidak ada tombol nonaktifkan. Bedanya dinyatakan lewat kalimat penjelas,
bukan ditebak.

## 6. `session.user.idRt` kosong — titik sentuh yang menentukan

Ini kenyataan teknis yang paling menentukan bentuk implementasinya. Resolver tenant
sudah menangani "akun tanpa RT", tapi hanya untuk satu peran, dan diperiksa dengan
perbandingan literal:

```
resolveSessionTenant()      → `if (session?.user?.role === "superadmin")`
wilayahSesi()               → `user?.role === "superadmin" && !user.idRt`
withViewTenant()            → idRt kosong = masuk jalur agregat
```

Tiga tempat itu harus sadar RW. Yang paling berbahaya **`withViewTenant`**: komentarnya
menyatakan sendiri bahwa `idRt` kosong berarti superadmin yang boleh agregat, dan itu
dianggap aman karena hanya superadmin yang tak punya `idRt`. Begitu RW ada, asumsi itu
runtuh — akun RW akan masuk jalur agregat tanpa penyaring `rw`.

**Aturan pengganti:** jangan lagi memakai "`idRt` kosong" sebagai tanda pengelola
aplikasi. Pakai peran secara eksplisit. Kalau tidak, setiap peran baru tanpa `idRt` akan
mengulang lubang yang sama.

`wilayahSesi` juga perlu cabang RW: `superadminTanpaRt` sekarang literal, jadi akun RW
akan dilaporkan memakai wilayah RT dari env build-time — label yang salah, persis bug
"Superadmin · RT 02 / RW 03" yang pernah terjadi.

## 7. API

| Endpoint | Sekarang | Untuk `rw` |
|---|---|---|
| `GET /api/v1/users` | semua RT utk superadmin | **RT dalam RW-nya** |
| `PATCH /api/v1/users` | kelola akun | **403** |
| `DELETE /api/v1/users` | dgn guard `bolehKelolaAkunEfektif` | **403** |
| `GET /api/v1/rt` | superadmin (semua RT) | **daftar RT dalam RW-nya, read-only** |
| `POST/PATCH /api/v1/rt/[id]` | superadmin | 403 |
| `GET/PUT /api/v1/settings/ai` | superadmin | 403 |
| agregat dashboard/kas/keluarga/warga/surat | `aggregateFlat` semua RT | **disaring `rw`** |

Kode error baru: `RW_TAK_TERDEFINISI` (akun rw tanpa nilai `rw` di registry — jangan
jatuh ke "lihat semua").

Tiga literal `"superadmin"` yang jadi titik sentuh:
`src/lib/tenant/resolve.ts:55`, `src/lib/tenant/active.ts:63`,
`src/lib/tenant/wilayah-sesi.ts:20`.

## 8. Pertanyaan terbuka

1. **Bagaimana akun RW tahu dia RW berapa?** Pilihan: kolom `rw` di baris akun di sheet
   `users`, atau `id_rt` berisi penanda khusus. Rekomendasi: **kolom `rw` di sheet
   `users`** — menambah kolom ke sheet produksi butuh izinmu, jadi ini pertanyaan
   tersendiri (§ya, mengubah skema produksi dilarang tanpa izin).
2. **Apakah RW boleh melihat saldo kas RT anggotanya?** Kalau boleh: apakah boleh melihat
   **rincian transaksi** atau hanya angka ringkasan? Saran saya ringkasan saja — rincian
   kas memuat nama warga dan nominal iuran mereka.
3. **Apakah RW boleh melihat data keluarga/warga (NIK, KK) RT anggotanya?** Saran saya
   **tidak**, lihat ringkasan jumlah saja. Ini data paling sensitif di aplikasi.
4. **Boleh RW menggabungkan lintas RW untuk pelaporan kelurahan?** Kalau ya, siapa yang
   mengizinkan — superadmin?
5. **Satu orang boleh jadi pengurus RW sekaligus Ketua RT?** Kalau tidak, perlu aturan
   tolak saat pengangkatan; kalau boleh, perlu aturan peran mana yang menang.

## 9. Acceptance criteria

1. Akun `rw` tidak bisa `PATCH /api/v1/users` → 403 (uji dengan request nyata, bukan UI).
2. Akun `rw` tidak bisa `POST /api/v1/rt` → 403.
3. Akun `rw` tidak bisa `GET/PUT /api/v1/settings/ai` → 403.
4. `GET /api/v1/users` untuk akun `rw` **hanya** mengembalikan akun RT dengan `rw` sama;
   diuji dengan fixture dua RW berbeda.
5. Akun `rw` **tidak bisa** melihat akun RT tetangga yang beda `rw`, walau mengirim
   `?rt=` RT tetangga itu.
6. Akun `rw` mengirim `?rw=` yang berbeda dari wilayahnya → tetap disaring ke wilayahnya
   sendiri (nilai dari klien diabaikan).
7. Akun `rw` tanpa `rw` di registry → `RW_TAK_TERDEFINISI`, bukan "lihat semua".
8. `aggregateFlat` untuk `rw` tidak pernah mengembalikan baris dari RT beda `rw`.
9. Akun `rw` berstatus `pending`/`nonaktif` tidak berhak apa pun (aturan peran-efektif).
10. Wilayah yang ditampilkan untuk akun `rw` memakai `rw` akunnya, **bukan** nilai env.
11. Halaman `/akun` untuk `rw` tidak merender tombol aksi mutasi apa pun.
12. Akun `rw` tidak bisa menyetujui registrasi → 403.
13. `wilayahSesi` untuk `rw` tidak pernah mengembalikan "Semua RT".
14. Tidak ada route agregat lain yang lolos dari penyaringan `rw` — disapu satu per satu
    (dashboard, kas, keluarga, warga, surat, pengaduan).
15. Akun `ketua`/`sekretaris` tetap berperilaku persis seperti sebelum perubahan (uji
    regresi suite yang ada: 536 vitest hijau).

## 10. Rencana kerja

**Fase 1 — fondasi peran**
Tambah `"rw"` ke `Role`; fungsi izin (`bolehLihatAkun`, `jangkauanSah` sadar-RW); ganti
pemeriksaan literal `"superadmin"` jadi peran-eksplisit di tiga resolver; cabang RW di
`wilayahSesi`. Belum ada UI.

**Fase 2 — penyaringan `rw` di jalur agregat**
Helper penyaring RT-berdasarkan-`rw` (satu tempat, dipakai semua route agregat) + sapu
seluruh route agregat. Ini fase yang paling mudah melahirkan kebocoran.

**Fase 3 — halaman Manajemen Akun lihat-saja**
`/akun` untuk `rw` tanpa kontrol mutasi; `GET /api/v1/users` disaring `rw`; `PATCH`
diuji benar-benar 403.

**Fase 4 — daftar RT read-only**
`GET /api/v1/rt` disaring `rw`, tanpa tombol tambah/edit/toggle.

## 11. Yang TIDAK dikerjakan PRD ini

- RW sebagai entitas dengan kas sendiri, pengurus sendiri, atau spreadsheet sendiri.
- RW bisa menyetujui/mengelola akun dalam wilayahnya.
- Penggabungan beberapa RW.
- Perubahan skema sheet produksi (butuh izin terpisah — lihat §8 no.1).

