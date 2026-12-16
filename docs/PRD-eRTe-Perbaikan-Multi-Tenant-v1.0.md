# PRD eRTe — Perbaikan Fungsionalitas Multi-Tenant (v1.0)

Status: Draft untuk review Udi
Tanggal: 2026-09-08

## 1. Ringkasan Eksekutif

Setelah migrasi ke multi-tenant (satu instance melayani banyak RT, commit
`9e92c45` dst.), beberapa fungsi inti rusak. Dua yang paling parah, dan ternyata
**satu rantai sebab-akibat**:

1. Superadmin **tidak bisa edit/hapus** data warga & KK.
2. Saat memilih RT di form, **field pilih-RT langsung hilang**.

PRD ini merapikan resolusi tenant di seluruh route dan memperbaiki UI pemilih RT,
supaya ketiga peran — **publik, pengurus per-RT, dan superadmin** — semuanya
berfungsi kembali. Fokus fase ini: **fungsi dulu** (bukan penyempurnaan UX/estetika).

## 2. Masalah yang Diselesaikan (hasil audit)

### 2.1 Rantai bug superadmin (PRIORITAS 1)

Akar masalah di `src/components/tenant/form-rt-field.tsx`:

```ts
if (rt.rtList.length === 0 || !rt.isAggregate || rt.locked) return null;
// isAggregate = !selected || selected === "_all"
```

Begitu superadmin memilih satu RT, `selected` terisi → `isAggregate` jadi `false`
→ komponen `return null` → **field-nya hilang.** Itulah "RT field langsung hilang".

Efek berantai: semua route tulis (`warga/[id]` PATCH, `keluarga/[id]` PATCH+DELETE,
`warga/[id]/status-tinggal`) kini **menolak mode agregat** via `rejectIfAggregate()`
dengan pesan "Pilih RT spesifik untuk...". Ini benar secara desain (menulis di mode
"Semua RT" = menulis ke RT yang salah). Tapi superadmin default-nya di mode agregat,
sehingga alurnya menjadi: mau edit → harus pilih RT → begitu dipilih field hilang →
pilihan tidak terlihat/tidak jelas tersimpan → submit ditolak "pilih RT dulu" →
**superadmin terjebak, tidak bisa edit/hapus apa pun.**

Jadi dua keluhan = satu bug UI.

### 2.2 Route baca/tulis warga tanpa konteks tenant (PRIORITAS 2)

Beberapa route membaca/menulis data warga lewat `repo.ts` (butuh
`activeSpreadsheetId()`), tapi tidak memasang konteks tenant, sehingga
`activeTenant()` melempar → **500**:

- `registrasi/klaim` (PUT) — **sudah terkonfirmasi 500**: memanggil `cocokkanKlaim()`
  yang membaca `keluarga` + `warga` tanpa tahu RT mana.
- `registrasi` (GET antrean pengurus, PATCH keputusan Ketua) — baca data warga.
- `users` (GET/POST manajemen akun) — perlu ditinjau.

### 2.3 Akun warga lahir tanpa RT

`createPendingUser` (`src/lib/sheets/users.ts`) membuat akun warga baru **tanpa
menulis `id_rt`**. Itulah kenapa `cocokkanKlaim` tidak tahu spreadsheet RT mana.
Keputusan produk (Udi): **warga memilih RT sendiri saat mengisi klaim** (Opsi A;
satu akun warga milik satu RT).

## 3. Non-goals (sadar di luar scope fase ini)

- Perbaikan estetika/UX halus pemilih RT — cukup berfungsi & terlihat jelas.
- Warga lintas-RT (satu akun punya keluarga di >1 RT) — satu akun = satu RT.
- Menyentuh alur aggregate READ yang sudah benar (dashboard/keluarga/warga GET
  sudah pakai `aggregateFlat` — jangan diubah).
- Mengubah kebijakan "route tulis menolak mode agregat" — itu benar, dipertahankan.

## 4. Perubahan yang Diminta

### 4.1 `FormRtField` tetap tampil setelah RT dipilih (Prioritas 1)

- Field pemilih RT **tidak boleh hilang** begitu sebuah RT dipilih. Ia tetap
  tampil menampilkan RT terpilih supaya superadmin bisa melihat dan menggantinya.
- Yang memakai `isAggregate` cukup **gerbang submit** (blokir submit + pesan
  "Pilih RT dulu" selama belum ada RT terpilih), bukan visibilitas field.
- Syarat tampil yang benar: field muncul bila **superadmin tanpa `id_rt` tetap**
  (yakni yang memang boleh memilih RT) dan daftar RT tidak kosong. `locked` (akun
  yang RT-nya sudah tetap) tetap menyembunyikan — itu benar.
- Setelah memilih, pilihan harus benar-benar tersimpan (cookie `selected_rt` via
  `/api/v1/tenant/select`) sebelum submit, supaya route tulis tidak menolak.

### 4.2 Konteks tenant untuk route yang baca/tulis warga (Prioritas 2)

- `registrasi/klaim` (PUT): jalankan `cocokkanKlaim()` di dalam
  `runWithTenant(tenant-dari-id_rt-pemohon, ...)`. Simpan klaim tetap di registry.
  `id_rt` kosong/tidak dikenal → **422 ramah, bukan 500**.
- `registrasi` (GET/PATCH) dan `users` (GET/POST): tinjau, dan bila membaca data
  warga, bungkus dalam konteks RT yang tepat (RT pemohon/target, **bukan** cookie
  superadmin). Konsisten dengan pola `withViewTenant`/`rejectIfAggregate` yang sudah
  dipakai di `warga/[id]` & `keluarga/[id]`.

### 4.3 Warga memilih RT saat registrasi (Opsi A)

- `klaimWargaSchema` (`src/lib/schemas/registrasi.ts`): tambah `id_rt` (wajib).
- `klaim-form.tsx`: tambah dropdown "Pilih RT" (wajib), sumber `GET /api/v1/publik/rt`,
  diletakkan **di atas** field No. KK/NIK. Ikuti pola field wajib yang sudah ada.
- PUT `registrasi/klaim`: validasi `id_rt` ada di registry; tulis `id_rt` ke row user;
  jalankan pencocokan di konteks RT itu (lihat 4.2).
- GET `registrasi/klaim`: sertakan `id_rt` tersimpan agar form bisa memuat ulang
  pilihan saat klaim `pending` dibuka lagi.
- Akun yang sudah `aktif` tetap tidak bisa mengubah klaim/RT (perilaku sudah ada).

## 5. Model Data

Tidak ada tabel baru. Kolom `id_rt` sudah dikenal di `users.ts` (`User.idRt`,
`setUserAccount` sudah bisa menulisnya) — cukup mulai mengisinya lewat 4.3.

## 6. Acceptance Criteria (uji per peran)

**Superadmin:**
- [ ] Pilih RT di form → field pemilih RT **tetap terlihat** menampilkan RT terpilih,
      bisa diganti.
- [ ] Setelah memilih RT spesifik, superadmin **bisa** edit warga, edit KK, dan hapus
      KK (tidak lagi ditolak "pilih RT dulu").
- [ ] Di mode "Semua RT", aksi tulis tetap ditolak dengan pesan jelas (bukan 500,
      bukan menulis ke RT acak).
- [ ] Daftar (read) di mode "Semua RT" tetap menampilkan data semua RT.

**Pengurus per-RT (punya `id_rt`):**
- [ ] Tidak ada perubahan perilaku — bisa lihat/kelola/verifikasi data RT-nya seperti
      sebelum migrasi (regresi nol).
- [ ] Antrean registrasi & keputusan Ketua tidak 500.

**Publik & warga:**
- [ ] Form registrasi klaim menampilkan dropdown "Pilih RT" wajib.
- [ ] PUT klaim dengan `id_rt` valid → 200 `{cocok:...}`; `id_rt` kosong/tak dikenal
      → 422 ramah, **bukan 500**.
- [ ] Klaim tersimpan membawa `id_rt` yang benar dan dicocokkan ke data RT itu.

**Umum:**
- [ ] `npm run lint` bersih, `npx tsc --noEmit` bersih, `npm test` lulus.
- [ ] Uji nyata di browser terhadap situs live untuk ketiga peran (bukan hanya lokal),
      sesuai pelajaran audit sebelumnya bahwa bug hidrasi/konteks hanya muncul di
      deployment nyata.

## 7. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Perbaikan `FormRtField` malah menampilkan field ke pengurus ber-`id_rt` | Pengurus bingung diminta pilih RT padahal RT-nya tetap | Syarat tampil hanya untuk superadmin tanpa `id_rt`; hormati `locked` |
| Warga salah pilih RT saat klaim | Klaim dicocokkan ke RT salah → "tidak cocok" walau data benar | RT wajib dipilih eksplisit; pesan hasil pencocokan menjelaskan alasannya |
| Masih ada route lain yang belum dijaga konteks tenant | 500 muncul di fungsi lain | Bagian audit (2.2) menyuruh tinjau menyeluruh, bukan tambal satu route |
| Menulis ke RT salah tetap lolos diam-diam | Data nyasar antar-RT | Pertahankan `rejectIfAggregate` di semua route tulis |

## 8. Rencana Rilis

Satu fase, dikerjakan berurutan supaya bisa diuji bertahap:

1. **Fix `FormRtField`** (Prioritas 1) — membebaskan superadmin dari kondisi terjebak.
2. **Konteks tenant** untuk `registrasi/klaim`, `registrasi`, `users` (Prioritas 2).
3. **Warga pilih RT** saat registrasi (Opsi A).
4. Audit ulang seluruh route: pastikan tidak ada lagi baca/tulis warga tanpa konteks
   tenant; laporkan sisa yang masih rawan.

**Definisi selesai:** semua acceptance criteria §6 terpenuhi, diuji nyata di browser
untuk publik + pengurus per-RT + superadmin.

## 9. Yang Sengaja TIDAK Dikerjakan

- Perombakan alur switcher/agregat yang sudah benar.
- Warga lintas-RT.
- Perbaikan kosmetik pemilih RT (fokus fungsi dulu, sesuai arahan).
