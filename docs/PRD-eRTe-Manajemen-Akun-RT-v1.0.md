> **PATCH SEBELUM PRD — jangan hapus, jangan tulis ulang.**
> Ditulis 13 Sep 2026 oleh Babu (audit kode pihak ketiga, sesi terpisah dari penulis PRD).
> Isinya temuan yang **belum** ditutup PRD di bawah ini. Lanjutkan menulis PRD
> seperti biasa, tapi **serap patch ini** ke dalamnya (§5.5 + §6 tambahan) sebelum
> menandai PRD selesai. Semua klaim di bawah sudah diverifikasi di kode nyata +
> data sheet produksi — bukan asumsi.

## P0 — Lubang kewenangan lewat pintu kedua: `PATCH /api/v1/registrasi`

PRD §5.2 sudah merancang pembatasan field per aktor untuk `PATCH /api/v1/users`
(`TARGET_PENGURUS`, larangan ubah `role`). **Tapi ada pintu kedua yang belum
dijaga**, dan PRD tidak menyebutnya sama sekali.

`src/app/api/v1/registrasi/route.ts` baris 97–113 — guard satu-satunya:

```ts
if (session.user.role !== "superadmin") {
    const target = (await listUsers()).find(...);
    if (!target || target.idRt !== session.user.idRt) { /* 403 */ }
}
```

Hanya memeriksa **`idRt`**. Tidak ada pemeriksaan `role` target, tidak ada
pemeriksaan `status` target. Bandingkan dengan §5.2 yang sudah benar untuk
`PATCH /users`. Lalu lihat apa yang ditulis service-nya:

```ts
// src/lib/services/registrasi.ts:28-37
export async function setujuiRegistrasi(email, aktorEmail) {
    return setUserAccount(email, { status: "aktif", role: "warga" }, aktorEmail);
    //                                              ^^^^^^^^^^^^^ DEMOSI SENYAP
}
export async function tolakRegistrasi(email, aktorEmail) {
    return setUserAccount(email, { status: "ditolak" }, aktorEmail);
    //                                              ^^^^^^^^^^^^ melumpuhkan pengurus aktif
}
```

**Dua serangan, keduanya di dalam RT yang sama** (aktor = Ketua/Sekretaris aktif,
target = akun di RT-nya):

| # | Kirim | Akibat | Yang dilanggar |
|---|---|---|---|
| 1 | `PATCH /registrasi {email: <ketua lain di RT-nya>, keputusan:"aktif"}` | `role` target ditimpa jadi `"warga"` — **demosi senyap**, tanpa error, tanpa jejak di UI | §4 non-goals: "pengurus tidak boleh mengubah peran"; §6: "Target ber-`role` pengurus → `403 TARGET_PENGURUS`" (itu untuk `/users`, tak berlaku di sini) |
| 2 | `PATCH /registrasi {email: <pengurus aktif>, keputusan:"ditolak"}` | `status` pengurus aktif jadi `"ditolak"` → **terkunci dari seluruh aplikasi**, dan §5.1 justru memperkuatnya (`pengurusEfektif` = `false`, `KunciHalaman` memantulkannya) | §4 non-goals: "menonaktifkan akun aktif" |

Keduanya lolos karena hanya `idRt` yang dicek, dan `superadmin` bebas RT sama sekali.

**Kenapa ini bukan teoretis.** `src/lib/auth/roles.ts:28` (kode Anda sendiri)
menulis: *"Akun `pending`/`ditolak` tetap membawa perannya di sheet (ketua yang
baru mendaftar tetap `role: ketua`)"*. Anda sudah mengasumsikan bahwa **akun
ber-`role` pengurus dengan `status: pending` itu keadaan yang normal dan
didukung**. Jadi begitu seorang superadmin menaikkan `role` seseorang sebelum
menyetujui statusnya — langkah yang §5.2 justru **buka** — percobaan pertama
meng-approve-nya lewat `/registrasi` akan menurunkannya jadi `warga` tanpa
peringatan. Ini bertabrakan langsung dengan asumsi yang tertulis di baris itu.

### Perbaikan yang diusulkan — §5.5 (baru)

Guard yang sama seperti §5.2, dipakai juga di `/registrasi`. Tolak sebelum
menyentuh service:

```
Kalau aktor bukan superadmin:
  target wajib ada, dan target.idRt === aktor.idRt          (sudah ada)
  target.role harus "warga"        → selain itu 403 TARGET_PENGURUS
  target.status harus "pending"    → selain itu 403 STATUS_TIDAK_VALID
```

Akibatnya `setujuiRegistrasi()` **tidak pernah** perlu menulis `role` lagi.
Hapus `role: "warga"` dari patch-nya — baris §5.2 Anda sudah menjamin target
selalu warga, jadi `role: "warga"` di sana bukan penyelamat, ia justru senjata
demosinya. Server yang lebih ketat, service yang lebih tumpul.

Superadmin tetap boleh memutuskan siapa pun (termasuk mengubah peran), tapi tetap
**wajib menolak aktor ber-`status` non-aktif** — persis kalimat Anda sendiri di
§5.1: *"kalau kolom `status` superadmin suatu saat diubah manual, ia tidak boleh
tetap bisa mengangkat dirinya sendiri."* Aturan itu harus berlaku di `/registrasi`,
bukan cuma di `/users`.

### Status implementasi §5.5 (13 Sep 2026, sesi lanjutan)

**Sudah dikerjakan:**

- Guard pintu kedua di `/registrasi`: target wajib `role === "warga"` →
  `403 TARGET_PENGURUS`; target wajib `status === "pending"` →
  `403 STATUS_TIDAK_VALID`. Diverifikasi di server nyata, bukan cuma unit test.
- `setujuiRegistrasi()` berhenti menulis `role: "warga"` — demosi senyap mati di
  sumbernya. Server lebih ketat, service lebih tumpul.
- Regresi terkunci di `src/app/api/v1/registrasi/route.test.ts` (6 test baru).

**Temuan baru saat verifikasi nyata** (masuk PRD, belum dikerjakan):

1. **`catatan` penolakan diterima skema tapi TIDAK PERNAH ditulis.** Tabel
   `users` tak punya kolom `catatan_tolak`: header aktualnya `email, nama, role,
   id_keluarga_terkait, is_aktif, status, no_kk_klaim, nik_klaim, nama_klaim,
   no_hp, diperbarui_oleh, dibuat_pada, diperbarui_pada, id_rt`. Akibatnya §5.3
   butir 1 ("ditolak, + alasan bila ada") dan §6 ("kartu merah + alasan")
   MUSTAHIL dipenuhi apa adanya — `RegistrasiQueue` menyuruh Ketua menulis
   alasan yang lalu dibuang. Perbaikan menuntut kolom baru di sheet produksi:
   **butuh keputusan pemilik data**, bukan perubahan skema sepihak.
2. **Guard halaman pengurus merender pesan, bukan redirect.** `/keluarga`,
   `/warga`, `/aduan`, `/surat/antrean`, `/akun`, `/surat` mengembalikan
   `<p>Hanya pengurus yang dapat…</p>` untuk akun non-aktif. Pesannya
   menyesatkan: perannya memang pengurus, yang kurang cuma `status`. Diubah jadi
   `redirect("/dashboard")` sesuai §5.1. `/surat` dulu bahkan tanpa guard status
   sama sekali (warga pending bisa membuka hub dan melihat kartu "Unduh
   Formulir").
3. **`redirect()` server component tak terlihat di HTTP.** Saat streaming,
   respons HTML selalu `200`; permintaan RSC membalas loop `307 → ?_rsc`, dan
   arah sebenarnya hanya ada sebagai penanda teks `NEXT_REDIRECT;replace;
   <tujuan>;307` di payload. Uji halaman WAJIB mengurai penanda itu — kalau
   hanya melihat header/status, redirect yang gagal lolos tanpa ketahuan.
4. **Cache 60 detik membuat uji tulis berurutan memberi hasil palsu.** Setelah
   satu run meng-approve `warga-pending`, run berikutnya melihat snapshot lama
   dan melaporkan `403 STATUS_TIDAK_VALID` — terlihat seperti bug guard. Uji
   tulis harus restart dev server (atau tunggu TTL) sebelum run berikutnya.

### Tambahan kriteria penerimaan (§6)

**Ketua/Sekretaris RT (aktif):**
- [ ] `PATCH /api/v1/registrasi` dengan `email` target ber-`role` ketua/sekretaris
      di RT-nya → `403 TARGET_PENGURUS`; `role` target **tidak berubah**.
- [ ] `PATCH /api/v1/registrasi` dengan `email` target ber-`status` `aktif` atau
      `ditolak` → `403 STATUS_TIDAK_VALID`; `status` target **tidak berubah**.
- [ ] `PATCH /api/v1/registrasi` dengan `email` warga RT lain → `403` (sudah ada,
      tetap diuji).

**Umum:**
- [ ] Test regresi: approve akun ber-`role` ketua/`status` pending **tidak**
      menurunkan `role`-nya jadi `warga`. (Ini yang paling mudah lolos tanpa
      sadar — bug-nya senyap.)
- [ ] Audit penutup (§8 langkah 4): daftar **semua** route yang memutuskan status
      akun, pastikan tiap-tiapnya memakai guard §5.2/§5.5 yang sama, bukan cuma
      `/users`.

## Catatan verifikasi (audit pihak ketiga)

Dicek langsung di kode VPS + sheet produksi, 13 Sep 2026:

- `PATCH /registrasi` baris 101: hanya `target.idRt !== session.user.idRt` — **terkonfirmasi**.
- `setujuiRegistrasi()` menulis `role: "warga"` — **terkonfirmasi** (`registrasi.ts:31`).
- `createPendingUser()` selalu `role: "warga"` + `status: "pending"` (`users.ts:99-121`),
  jadi satu-satunya jalur menuju "pengurus pending" adalah `setUserAccount()` —
  yaitu `PATCH /users` yang §5.2 buka untuk superadmin. **Jalurnya ada.**
- `setUserAccount` menerima `role` **dan** `status` sekaligus (`users.ts:178-190`) —
  jadi urutan "naikkan role dulu, setujui kemudian" memang mungkin.
- Sudah benar dan **jangan diubah**: `bolehApproveEfektif` sudah dipasang di
  `/registrasi` (baris 26, 56); `pengurusEfektif` sudah menggantikan `isPengurus`
  mentah di 15 route; `listRegistrasiPending` menyaring `idRt` dengan ketat.
  Pekerjaan §5.1 sudah jalan — yang kurang cuma pintu kedua ini.

**Semua klaim di atas bisa direproduksi dari kode; belum ada satu pun uji tulis
ke produksi yang dijalankan.** Kalau mau bukti empiris, ujilah di satu RT dengan
akun uji — bukan di data warga asli.

---

> **PATCH SEBELUM PRD — jangan hapus, jangan tulis ulang.**
>
> Dokumen ini ditulis SEBELUM implementasi. Isinya tetap utuh di bawah. Patch
> ini mencatat apa yang berubah saat dibangun dan diverifikasi ke produksi, jadi
> kalau ada pertentangan antara §3/§4 di bawah dengan patch ini, **patch ini
> yang berlaku**.
>
> Status: **§5.5 sudah dibangun dan di-push** (commit `f4e6fe1`, 13 Sep 2026).

## P1 — §4 non-goals DIBATALKAN untuk tiga hal (keputusan Udi, 13 Sep 2026)

§4 di bawah menulis, sebagai non-goals sadar:

> *"Pengurus RT tidak boleh: mengubah peran (`role`), mengangkat/menjabut
> Sekretaris, menonaktifkan akun aktif, mengaktifkan akun yang sudah ditolak,
> menghapus akun..."*

Empat dari lima butir itu **sekarang dibatalkan** atas permintaan langsung Udi:
*"management akun di tiap RT, ketua harus bisa ganti rol warga jadi sekretaris,
juga bisa menonaktifkan dan hapus warganya"*, dan *"sekertaris bisa hapus dan
non aktifkan warganya"*.

### Aturan yang berlaku sekarang

Dua sumbu dipisah, karena kewenangannya memang beda:

| Sumbu | Siapa | Target | Nilai yang sah |
|---|---|---|---|
| **Peran** | Ketua **saja** | warga atau sekretaris | `warga` ↔ `sekretaris` |
| **Status** | Ketua + Sekretaris | **warga saja** | `aktif`, `nonaktif`, `ditolak` (transisi terbatas) |
| **Hapus** | Ketua + Sekretaris | **warga saja** | — |

**Kenapa `sekretaris` boleh jadi target ubah peran, padahal `ketua` tidak.**
Kalau target dibatasi `warga` saja, pengangkatan Sekretaris oleh Ketua menjadi
satu arah: Ketua bisa mengangkat, tak bisa menurunkan, dan pemulihannya harus
lewat superadmin. `ketua` sendiri tetap ditolak — satu Ketua per RT (§5.1), dan
Ketua yang bisa membuat Ketua kedua tak bisa dibatalkan dari dalam RT.

**Kenapa akun pengurus bukan target status/hapus.** Ketua yang membekukan
Sekretarisnya sendiri meninggalkan RT tanpa pengurus, dan tak ada jalur
pemulihan dari dalam RT. Ini juga yang menjaga `SELF_LOCKOUT`: Ketua yang
menonaktifkan akunnya sendiri ditolak `403`.

**Superadmin tidak berubah sama sekali** — semua akun, semua aksi, switcher RT
utuh. Diverifikasi ulang: `src/app/api/v1/users/route.test.ts` punya 11 test
khusus superadmin (§5.2, §6 di bawah), semuanya masih lulus tanpa diubah.

## P2 — Status akun baru: `nonaktif`

§5.1 di bawah hanya mengenal `pending | aktif | ditolak`. Ditambah **`nonaktif`**,
dan sengaja BUKAN memakai `ditolak`:

- Warga yang dinonaktifkan pengurus **bukan pendaftar yang ditolak**. Memakai
  `ditolak` membuat dia melihat *"Pendaftaran akun kamu ditolak"* padahal ia
  sudah lama jadi warga, dan mendorongnya mendaftar ulang.
- `nonaktif` bisa dibalik (`nonaktif` → `aktif`); `ditolak` dari `pending` tidak.

Transisi status sekarang **tabel eksplisit** di `src/lib/auth/roles.ts`
(`TRANSISI_PENGURUS`), bukan rantai `if`:

```
pending  → aktif | ditolak
aktif    → nonaktif
nonaktif → aktif
ditolak  → (kosong)
```

`ditolak` hanya sah dari `pending`. Warga aktif yang dibekukan memakai
`nonaktif`. Tabel, bukan `if`-chain, karena aturan ini dibaca ulang tiap kali
ada status baru dan rantai kondisi mudah tertinggal satu cabang.

## P3 — UI memutuskan per BARIS, bukan per halaman

§6 di bawah menulis tombol **Hapus/Nonaktifkan/Aktifkan** "hanya superadmin".
Itu sekarang salah. Tapi perhatikan: satu tabel `/akun` memuat pengurus **dan**
warga sekaligus, jadi izin dihitung **per baris** (`izin()` di
`users-manager.tsx`), bukan sekali untuk halaman.

Server tetap pemutus akhir (`users/route.ts`). UI hanya tidak menawarkan aksi
yang pasti gagal — menyembunyikan tombol bukan kontrol akses, dan tidak pernah
dianggap begitu di dokumen ini.

---

# PRD eRTe — Manajemen Akun per-RT & Dashboard Akun Menunggu (v1.0)

Status: Draft untuk review Udi
Tanggal: 2026-09-13
Prasyarat: PRD Multi-Tenant v1.0 sudah jalan (registry RT, `activeTenant`, switcher, agregat)

## 1. Ringkasan

Dua keluhan, satu akar: **status akun tidak dipakai sebagai penentu kewenangan.**

1. Ketua RT tidak bisa mengurus akun warganya sendiri. Halaman `/akun` dan
   endpoint `/api/v1/users` dikunci `role === "superadmin"` — ketua RT diarahkan
   balik ke `/dashboard`, dan kalau memanggil API langsung dapat `403`.
2. Warga baru yang mendaftar langsung dibuang ke layar penuh "Lengkapi data
   warga" tanpa sidebar, tanpa dashboard, dan tanpa cara apa pun untuk tahu
   keputusannya. Satu-satunya jalan adalah keluar lalu masuk lagi.

Fase ini menyelesaikan dua hal itu sekaligus, dan **menutup lubang kewenangan**
yang ketemu saat audit: hari ini tidak ada satu pun route data yang memeriksa
status akun, jadi pengurus yang akunnya masih `pending` sudah bisa membaca data
warga, antrean surat, dan aduan RT-nya.

## 2. Kondisi kode saat ini (hasil audit, bukan asumsi)

| Tempat | Kenyataan hari ini |
|---|---|
| `src/app/api/v1/users/route.ts` | `GET`/`PATCH`/`DELETE` semua di-guard `session?.user.role !== "superadmin"` → `403`. Helper `dalamJangkauan(aktorIdRt, targetIdRt)` **sudah ada** di file ini (superadmin tanpa RT = semua; pengurus RT = akun RT-nya + akun tanpa RT). Sudah ada pula `SELF_LOCKOUT`, `SELF_DELETE`, dan larangan pengurus RT memindah akun ke RT lain. |
| `src/app/(app)/akun/page.tsx` | `if (session.user.role !== "superadmin") redirect("/dashboard")`. |
| `src/app/(app)/pendaftar/page.tsx` + `RegistrasiQueue` | **Sudah** jalan untuk Ketua/Sekretaris (`bolehApprove`), **sudah** di-scope per-RT lewat `session.user.idRt`. |
| `src/app/api/v1/users/pending-count/route.ts` | Sama: `bolehApprove`, filter ketat `u.idRt === aktorIdRt`. |
| `src/lib/auth/roles.ts` | `PENGURUS = [sekretaris, ketua, superadmin]`, `BOLEH_APPROVE = [ketua, sekretaris, superadmin]`. Tidak ada turunan yang memperhitungkan `status`. |
| `src/app/(app)/layout.tsx` (baris ~25) | `if (session.user.status !== "aktif")` → `return` layar penuh, **tanpa** `AppShell` (tidak ada sidebar), memuat `KlaimForm`, tombol Keluar. Tidak ada pemantauan status. |
| `src/app/page.tsx`, `src/proxy.ts` | Landing mengalihkan ke `/dashboard` hanya kalau `status === "aktif"`; `proxy` mengalihkan `/` ke `/dashboard` murni dari keberadaan cookie → akun pending yang membuka `/` mendarat di `/dashboard`. |
| Semua route data (`keluarga`, `warga`, `surat`, `surat/saya`, `pengaduan`, `dashboard/ringkasan`) | Guard-nya **`isPengurus(role)` saja** — atau cuma "ada sesi". Tidak satu pun memeriksa `status`. Akun `pending` ber-role `ketua` bisa membaca seluruh register RT-nya. |
| `src/lib/services/notifikasi.ts` | Menghitung `suratMenunggu` + `aduanBaru` untuk setiap `pengurus`, tanpa melihat `status` → akun pending dapat lonceng "3 permohonan surat menunggu persetujuan". |
| `src/lib/sheets/users.ts` | `createPendingUser()` (login pertama, `status=pending`, `id_rt` kosong), `setKlaimIdentitas()` (warga pilih RT saat klaim), `setUserAccount(email, {role,status,idKeluargaTerkait,idRt}, actorEmail)`, `deleteUser(email)`. |
| `src/app/api/v1/registrasi/klaim/route.ts` | `GET` membalas `{status, id_rt, no_kk, nik, nama, no_hp}` milik akun sendiri; `PUT` menolak `409 SUDAH_AKTIF` kalau akun sudah aktif. |

Dua ketidakkonsistenan aturan yang harus dibereskan bersamaan:

- **A1 — "belum diklaim" tidak konsisten.** `dalamJangkauan()` (users) menganggap
  akun `id_rt = null` boleh dilihat **semua** pengurus RT; `listRegistrasiPending()`
  dan `pending-count` menyaring `u.idRt === aktorIdRt` **ketat**. Akibat hari ini:
  pengurus RT mana pun bisa memutuskan pendaftar yang belum memilih RT, padahal
  ia tak muncul di antreannya. Dua aturan, satu data.
- **A2 — kewenangan tidak pernah memeriksa status akun.** Lihat tabel di atas.
  Ini bukan teoretis: begitu `/akun` dibuka untuk Ketua (tujuan #1), ketua yang
  belum disetujui ikut dapat kewenangan pengurus penuh.

## 3. Tujuan

Setelah fase ini:

- **Ketua & Sekretaris RT** punya halaman **Manajemen Akun** untuk RT-nya:
  melihat daftar akun RT-nya dan **menyetujui / menolak pendaftar baru**, tanpa
  bisa menyentuh akun RT lain, akun pengurus, peran, atau menghapus apa pun.
- **Warga pending masuk dashboard sungguhan** (sidebar tampil, akun jelas
  teridentifikasi) yang isinya **hanya** kartu status + tombol **Cek status**
  (+ form klaim selama belum diisi). Menu lain terkunci, bukan disembunyikan.
- **Kewenangan pengurus hanya hidup untuk akun yang sudah disetujui**
  (status efektif), di semua route data maupun di UI.

## 4. Non-goals (sadar di luar scope)

- **Pengurus RT tidak boleh**: mengubah peran (`role`), mengangkat/menjabut
  Sekretaris, menonaktifkan akun aktif, mengaktifkan akun yang sudah ditolak,
  menghapus akun, atau memindah akun ke RT lain. Semua itu tetap superadmin.
- Tidak menyentuh alur klaim yang sudah benar (`klaimWargaSchema`, wajib pilih RT).
- Tidak menambah polling/websocket. Pemantauan status cukup tombol manual —
  `auth()` sudah membaca status terbaru dari Sheets setiap request, jadi
  `router.refresh()` sudah memadai.
- Tidak mengubah kebijakan "akun satu RT" maupun alur switcher/agregat.
- Tidak memberi pengurus RT akses ke `/rt` (registry RT) — tetap superadmin.

## 5. Perubahan

### 5.1 Kewenangan: status jadi bagian dari peran efektif

**Status: SUDAH SELESAI di kode.** Terverifikasi di working tree: 15 route API
memakai `pengurusEfektif`, **0 sisa** `isPengurus(` mentah di `src/app/` dan
`src/lib/services/` (sisanya hanya definisi + test di `roles.ts`/`roles.test.ts`).
Sisa pekerjaan fase ini: lulus test + verifikasi browser.

`src/lib/auth/roles.ts` — tambah satu turunan, jangan bikin sistem peran baru:

```ts
/** Pengurus yang boleh menyetujui pendaftar. Sama seperti BOLEH_APPROVE. */
export const BOLEH_KELOLA_AKUN: Role[] = ["ketua", "sekretaris", "superadmin"];
export function bolehKelolaAkun(role?: Role): boolean;
```

Lalu aturan tunggal yang dipakai **server** untuk semua kewenangan pengurus —
pengurus hanya berwenang kalau akunnya sudah disetujui:

```
pengurusEfektif = pengurus && status === "aktif"
```

`status` diambil dari `auth()` (NextAuth me-refresh token dari Sheets tiap
request, jadi tidak basi). Ganti setiap pemakaian kewenangan pengurus di route
data agar memakai `pengurusEfektif`, bukan `isPengurus` mentah:

| File | Guard baru |
|---|---|
| `src/app/api/v1/keluarga/route.ts` | 401 tanpa sesi → 403 kalau `!pengurusEfektif` |
| `src/app/api/v1/warga/route.ts` | idem |
| `src/app/api/v1/surat/route.ts`, `surat/cetak`, `surat/antrean` | idem |
| `src/app/api/v1/pengaduan/route.ts` | idem |
| `src/app/api/v1/dashboard/ringkasan/route.ts` | idem |

Halaman pengurus (`/keluarga`, `/warga`, `/aduan`, `/surat/antrean`,
`/verifikasi`, `/pendaftar`) ikut mengarahkan ke `/dashboard` kalau
`session.user.status !== "aktif"`.

`ambilNotifikasi()` (`src/lib/services/notifikasi.ts`) menerima flag
`pengurusAktif` (bukan `pengurus` mentah) dan hanya menghitung
`suratMenunggu`/`aduanBaru` kalau flag itu true. `pendingCount` tetap boleh
dihitung untuk pengurus aktif saja.

**Catatan superadmin:** superadmin selalu `aktif` (bootstrap dari env), jadi
aturan ini tidak mengunci pengelola. Tapi route **mutasi** (`PATCH`/`DELETE
users`, approve registrasi) tetap wajib menolak aktor ber-status non-aktif —
kalau kolom `status` superadmin suatu saat diubah manual, ia tidak boleh tetap
bisa mengangkat dirinya sendiri.

### 5.2 Manajemen Akun per-RT (`/akun`)

**Guard route** (`src/app/api/v1/users/route.ts`): `superadmin` → `bolehKelolaAkun`.
Bukan sekadar mengganti nama guard — field yang boleh diubah dibatasi per aktor,
karena membuka route ini ke ketua tanpa pembatasan = eskalasi peran.

Aturan izin (server, bukan UI):

| Aktor | Boleh lihat | Boleh ubah |
|---|---|---|
| Superadmin tanpa `id_rt` | semua akun | `status`, `role`, `idRt`, hapus |
| Superadmin dengan `id_rt` | akun RT-nya | idem, terbatas RT-nya |
| Ketua/Sekretaris (aktif, punya `id_rt`) | akun RT-nya; **yang belum punya RT tidak terlihat** (selaras dengan `listRegistrasiPending`, menutup A1) | **hanya `status` → `aktif`/`ditolak`**, dan hanya untuk akun ber-`role = "warga"` di RT-nya. Field `role`/`idRt` di body → `403`. Target ber-`role` pengurus → `403`. Hapus → `403`. |

Ditolak dengan kode + pesan Indonesia yang bisa dibaca (`BUKAN_KEWENANGAN`,
`TARGET_PENGURUS`, `STATUS_TIDAK_VALID`), bukan `403` telanjang.

**Halaman** `/akun`: izin dibuka untuk `bolehKelolaAkun`, dengan copy yang
berbeda per peran (superadmin: "kelola semua akun & peran"; ketua/sekretaris:
"setujui pendaftar di RT kamu"). `UsersManager` menyembunyikan kontrol yang tak
boleh dipakai:
- Kolom pemilih `role` dan RT: hanya superadmin.
- Tombol **Hapus**, **Nonaktifkan**, **Aktifkan**: hanya superadmin.
- Kartu/tab pendaftar tetap memakai alur yang **sudah ada** di `/pendaftar`
  (`RegistrasiQueue`) — jangan bikin jalur approve kedua. `/akun` untuk pengurus
  RT cukup menautkannya; sumber kebenaran approve tetap satu.

**Menu:** item `Manajemen Akun` di `nav-items.ts` muncul untuk
`bolehKelolaAkun && aktif`, label menyesuaikan peran. Tidak disorok di balik
superadmin lagi.

### 5.3 Dashboard untuk akun pending (`/dashboard`)

Bentuk yang diminta: **masuk dashboard, sidebar ada, isi dashboard = kartu
status + tombol Cek status.**

**Layout** (`src/app/(app)/layout.tsx`): buang `return` layar penuh. Selalu
render `AppShell`, dan teruskan `status` akun ke shell supaya nav bisa dikunci:

- `AppShell` menerima `statusAkun: "pending" | "aktif" | "ditolak"`.
- Kalau bukan `aktif`: item nav dirender **nonaktif** (`aria-disabled`, klik
  tidak berpindah) + keterangan "Menunggu verifikasi". Bottom nav ikut terkunci.
  Sidebar tetap tampil (permintaan eksplisit), hanya tidak bisa dipakai.
- `pengurus`/`bisaApprove` yang diteruskan ke `AppShell` dipakai sebagai
  `pengurusEfektif` (§5.1) supaya menu pengurus tidak muncul sebelum disetujui.

**Isi dashboard** (`src/app/(app)/dashboard/page.tsx`): kalau
`status !== "aktif"`, render **`StatusAkunCard`** saja — jangan render
`HomeHero`, `NotifikasiPanel`, `HomeMenuGrid`, `DashboardTiles`. Kartu memuat:

1. Judul + ikon sesuai keadaan: **"Akun kamu belum diverifikasi"** (pending) /
   **"Akun kamu ditolak"** (ditolak, + alasan bila ada).
2. Ringkasan yang sudah diklaim: RT tujuan, nama, No. KK, NIK, No. HP — dari
   `GET /api/v1/registrasi/klaim`. Di-mask sebagian NIK (mis. `3204••••••••1234`)
   karena kartu ini tampil di area dashboard, bukan layar privat.
3. **Form klaim** (`KlaimForm`) dilipat di kartu ini selama klaim belum lengkap;
   kalau sudah lengkap, tampil ringkasan + tombol "Perbaiki data".
4. Tombol **"Cek status"** → panggil ulang `GET /api/v1/registrasi/klaim`, lalu
   `router.refresh()`. Kalau masih pending: toast "Masih menunggu persetujuan
   pengurus RT". Kalau sudah aktif: halaman berubah sendiri jadi dashboard penuh
   (server component membaca sesi baru) — **tanpa perlu logout**.
5. Baris status kecil: "Masuk sebagai {email}" + tombol Keluar (tetap ada,
   supaya warga bisa pindah akun kalau salah login).

**Halaman lain saat pending:** komponen kecil `<KunciHalaman/>` (client,
`usePathname`) dipasang di layout; kalau status bukan `aktif` **dan** path bukan
`/dashboard` → `router.replace("/dashboard")`. Jadi `/profil`, `/surat`,
`/keluarga`, dst. memantul ke kartu status, sementara `/dashboard` tetap boleh.
Tanpa ini warga bisa menyusuri URL manual ke halaman pengurus.

**Landing/proxy** (`src/app/page.tsx`, `src/proxy.ts`): tidak diubah. Akun
pending yang membuka `/` tetap mendarat di `/dashboard`, dan di sana ia melihat
kartu status — perilaku yang justru diinginkan sekarang.

### 5.4 Konsistensi aturan "belum diklaim" (menutup A1)

Satu aturan untuk semua jalur: **akun tanpa `id_rt` hanya terlihat dan hanya
bisa diputuskan superadmin tanpa RT.**
- `GET /api/v1/users`: pengurus RT tidak menerima baris ber-`id_rt` kosong
  (sekarang `dalamJangkauan()` mengirimkannya).
- `PATCH /api/v1/users` (approve): target wajib `target.idRt === aktor.idRt`
  (sekarang `null` lolos).
- `listRegistrasiPending()` dan `pending-count` sudah benar — jangan diubah,
  justru jadi patokannya.

### 5.5 Pintu kedua: `PATCH /api/v1/registrasi` (serapan P0 audit)

§5.2 mengatur pembatasan field untuk `PATCH /api/v1/users`. Ternyata ada
**pintu kedua** dengan kewenangan yang sama — memutuskan status akun — yang
tidak dijaga: `src/app/api/v1/registrasi/route.ts`.

**Lubangnya.** Guard lama (baris 97–113 pra-perbaikan) hanya memeriksa
`target.idRt !== session.user.idRt`. Tidak ada pemeriksaan `role` maupun
`status` target. Karena service-nya ikut menulis field itu, lahir dua
serangan di dalam RT yang sama (aktor = Ketua/Sekretaris aktif):

| # | Kirim | Akibat | Dilanggar |
|---|---|---|---|
| 1 | `PATCH /registrasi {email: <ketua lain di RT-nya>, keputusan:"aktif"}` | `setujuiRegistrasi()` dulu menulis `role: "warga"` (`registrasi.ts:31`) → **demosi senyap**, tanpa error, tanpa jejak UI | §4 non-goals "pengurus tidak boleh mengubah peran" |
| 2 | `PATCH /registrasi {email: <pengurus aktif>, keputusan:"ditolak"}` | `tolakRegistrasi()` menulis `status: "ditolak"` (`registrasi.ts:36`) → pengurus aktif **terkunci dari aplikasi**; §5.1 justru memperkuat (`pengurusEfektif=false`, `KunciHalaman` memantulkan) | §4 non-goals "menonaktifkan akun aktif" |

Bukan teoretis: `roles.ts:28` sendiri sudah menyatakan akun `pending`/`ditolak`
tetap membawa perannya (ketua yang baru mendaftar tetap `role: ketua`), dan
§5.2 justru **membuka** jalur "naikkan `role` dulu, setujui kemudian" lewat
`/users` (satu panggilan `setUserAccount` menerima `role` + `status`
sekaligus). Approve pertama lewat `/registrasi` akan menurunkan role itu tanpa
peringatan.

**Aturan (server, guard yang sama seperti §5.2).** Kalau aktor bukan superadmin,
setelah cek `idRt`:

```
target.role   harus "warga"    → selain itu 403 TARGET_PENGURUS
target.status harus "pending"  → selain itu 403 STATUS_TIDAK_VALID
```

**Perbaikan turunan (sudah diterapkan).** `setujuiRegistrasi()` tidak lagi
menulis `role: "warga"` — server sudah menjamin target selalu warga, jadi
penulisan itu bukan penyelamat melainkan senjata demosinya. Server lebih ketat,
service lebih tumpul.

Superadmin tetap boleh memutuskan siapa pun (termasuk mengubah peran), tapi
tetap **wajib menolak aktor ber-`status` non-aktif** — kalimat §5.1 berlaku di
`/registrasi`, bukan cuma di `/users`.

## 6. Kriteria Penerimaan

**Ketua/Sekretaris RT (aktif):**
- [ ] Menu "Manajemen Akun" muncul; halaman terbuka, berisi akun RT-nya.
- [ ] Setujui / tolak pendaftar RT-nya → status berubah, hilang dari antrean,
      lonceng badge ikut turun.
- [ ] Pendaftar RT lain **tidak muncul**; panggil `PATCH /api/v1/users` dengan
      email RT lain lewat curl → `403`.
- [ ] Kirim `role: "superadmin"`, `idRt: "<RT lain>"`, atau `DELETE` lewat curl
      → `403` (bukan diam-diam diterima).
- [ ] Target yang ber-`role` pengurus (ketua/sekretaris) → `403 TARGET_PENGURUS`.
- [ ] Pendaftar tanpa `id_rt` tidak muncul di daftar maupun antreannya.
- [ ] **Pintu kedua (§5.5):** `PATCH /api/v1/registrasi` dengan email target
      ber-`role` ketua/sekretaris di RT-nya → `403 TARGET_PENGURUS`; `role`
      target **tidak berubah**.
- [ ] **Pintu kedua (§5.5):** `PATCH /api/v1/registrasi` dengan email target
      ber-`status` `aktif` atau `ditolak` → `403 STATUS_TIDAK_VALID`; `status`
      target **tidak berubah**.
- [ ] **Pintu kedua (§5.5):** email warga RT lain → `403` (guard `idRt` lama,
      tetap diuji).

**Warga pending:**
- [ ] Login → masuk `/dashboard` **dengan sidebar**, isinya kartu "Akun kamu
      belum diverifikasi".
- [ ] Form klaim tetap bisa diisi/diperbaiki dari kartu itu (termasuk pilih RT).
- [ ] Menu lain (Surat, Data Warga, dst.) tampak tapi terkunci; buka URL-nya
      langsung (mis. `/surat`) → memantul ke `/dashboard`.
- [ ] Tombol **Cek status** → masih pending: pesan jelas. Setelah pengurus
      menyetujui: klik sekali → dashboard penuh terbuka **tanpa logout**.
- [ ] Akun `pending` ber-`role` ketua: `GET /api/v1/keluarga`, `/warga`,
      `/pengaduan`, `/surat`, `/api/v1/dashboard/ringkasan` → `403`, dan
      `NotifikasiPanel` tidak menghitung antrean surat/aduan.
- [ ] Akun `ditolak`: kartu merah + alasan, tidak ada tombol Cek status yang
      sia-sia.

**Superadmin:**
- [ ] Semua kemampuan lama utuh: lihat semua RT, ubah `role`, pindah RT, hapus.
- [ ] Guard `SELF_LOCKOUT` / `SELF_DELETE` tetap menolak.

**Umum:**
- [ ] `npm test` lulus (test baru: matriks izin per aktor × target, guard status
      pengurus, dan satu test yang memastikan `/dashboard` pending merender
      kartu status, bukan `DashboardTiles`).
- [ ] **Test regresi (§5.5):** approve akun ber-`role` ketua / `status` pending
      lewat `PATCH /api/v1/registrasi` **tidak** menurunkan `role`-nya jadi
      `warga`. Ini yang paling mudah lolos tanpa sadar — bug-nya senyap.
- [ ] **Audit penutup (§8 langkah 4):** daftar **semua** route yang memutuskan
      status akun, pastikan tiap-tiapnya memakai guard §5.2/§5.5 yang sama,
      bukan cuma `/users`.
- [ ] `npx tsc --noEmit` dan `npm run lint` bersih.
- [ ] Diverifikasi di browser nyata untuk 4 peran: warga pending, warga aktif,
      ketua RT, superadmin — di **dua RT berbeda** untuk membuktikan isolasi.

## 7. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Membuka `/api/v1/users` untuk ketua tanpa pembatasan field | Ketua mengangkat dirinya `superadmin` | Pembatasan field per aktor di server (§5.2) + test matriks izin; UI bukan pengaman |
| Guard status baru mengunci pengurus yang sah | Ketua RT tak bisa kerja karena kolom `status`-nya kosong di sheet lama | `toUser()` sudah fallback `status` dari `is_aktif`; superadmin bootstrap selalu aktif. Uji dulu di satu RT sebelum semua |
| Menu terkunci bikin warga mengira aplikasi rusak | Kebingungan | Label "Menunggu verifikasi" pada item nav + kartu status menjelaskan langkah berikutnya |
| `router.refresh()` tidak memperbarui status | Tombol Cek status terasa tak bekerja | `auth()` me-refresh token dari Sheets tiap request — verifikasi nyata sebelum rilis; kalau ternyata token di-cache, tambah `unstable_update`/endpoint status khusus (dicatat sebagai risiko, bukan diimplementasikan buta) |
| Dua jalur approve (di `/akun` dan `/pendaftar`) | Data ganda, dua sumber kebenaran | `/akun` hanya menautkan ke `/pendaftar`; tak ada form approve baru |

## 8. Rencana Rilis

Berurutan, tiap langkah bisa diuji sendiri:

1. **Peran efektif** (§5.1) — tambah `bolehKelolaAkun` + guard status di route
   data & notifikasi. Ini penutup lubang keamanan; kerjakan lebih dulu, terpisah
   dari UI, supaya bisa diverifikasi tanpa menyentuh tampilan.
2. **Manajemen Akun per-RT** (§5.2 + §5.4 + §5.5) — guard route + pembatasan
   field, tutup pintu kedua `/registrasi`, lalu buka halaman & menu.
3. **Dashboard pending** (§5.3) — `StatusAkunCard`, kunci nav, `<KunciHalaman/>`.
4. Sapu bersih: cek ulang tiap route/halaman pengurus benar-benar memakai
   `pengurusEfektif`; laporkan sisa yang belum. **Sudah diaudit** (13 Sep 2026):
   0 sisa `isPengurus(` mentah di `src/app/` & `src/lib/services/`. Sisa audit
   penutup §6: pastikan tiap route yang *memutuskan status akun* memakai guard
   §5.2/§5.5 — jangan cuma `/users`.

**Definisi selesai:** semua kriteria §6 terpenuhi, diuji nyata di browser untuk
empat peran pada dua RT berbeda.

## 9. Yang Sengaja TIDAK Dikerjakan

- Pengurus RT mengubah peran / menghapus / menonaktifkan akun, dan mengangkat
  Sekretaris — tetap superadmin.
- Polling status otomatis atau notifikasi real-time saat approve (tombol manual
  dulu; `auth()` sudah segar).
- Warga lintas-RT, verifikasi email, dan perubahan pada alur undangan/pendaftaran
  yang sudah ada.
- Perombakan estetika shell/nav — fokus fungsi & kejelasan status.
