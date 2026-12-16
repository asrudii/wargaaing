# TODO — Manual (dikerjakan sendiri)

Langkah yang harus dilakukan manual, di luar kode. Centang kalau sudah.

## Setup Google (wajib sebelum data jalan)

- [ ] Buat Google Cloud project + aktifkan **Google Sheets API** & **Google Drive API**
- [ ] Buat **service account**, unduh key JSON
- [ ] Set quota cap di Cloud Console ke batas free tier (cegah tagihan tak sengaja — PRD §5.5)
- [ ] Buat 1 spreadsheet, **share ke email service account** (Editor)
- [ ] Isi `.env.local` dengan kredensial asli:
  - [ ] `GOOGLE_SERVICE_ACCOUNT_EMAIL`
  - [ ] `GOOGLE_PRIVATE_KEY_B64` — base64 dari private key PEM
  - [ ] `SPREADSHEET_ID`
  - [ ] `AUTH_SECRET` — ganti placeholder (`openssl rand -base64 32`)
  - [ ] `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` — OAuth client dari Google Cloud
  - [ ] `SUPERADMIN_EMAILS` — email kamu (bootstrap superadmin)

## Struktur sheet (header row wajib ada persis)

Row 1 = nama kolom. App resolve kolom by nama, bukan index. Jangan ubah nama header.

- [ ] Tab **`keluarga`** — kolom sesuai PRD §6.1:
      `id_keluarga, no_kk, nama_kepala_keluarga, nik_kepala_keluarga, alamat, blok_gang, rt, rw, kelurahan_desa, kecamatan, kabupaten_kota, provinsi, kode_pos, status_kepemilikan_rumah, status_domisili_keluarga, tanggal_mulai_domisili, no_telepon_kk, email_kk, foto_kk_file_id, jumlah_anggota, status_verifikasi, catatan_verifikasi, dibuat_oleh, dibuat_pada, diperbarui_oleh, diperbarui_pada, diverifikasi_oleh, diverifikasi_pada, consent_pdp, consent_pada, is_aktif`
- [ ] Tab **`warga`** — kolom sesuai PRD §6.2:
      `id_warga, id_keluarga, no_kk, nik, nama_lengkap, jenis_kelamin, tempat_lahir, tanggal_lahir, agama, pendidikan_terakhir, jenis_pekerjaan, golongan_darah, status_perkawinan, status_hubungan_dalam_keluarga, kewarganegaraan, no_paspor, no_kitas_kitap, nama_ayah, nama_ibu, no_telepon, status_tinggal, tanggal_status_tinggal, keterangan_status, status_verifikasi, dibuat_oleh, dibuat_pada, diperbarui_oleh, diperbarui_pada, is_aktif`
- [ ] Tab **`users`** — PRD §6.3:
      `email, nama, role, id_keluarga_terkait, is_aktif, dibuat_pada, login_terakhir`
- [ ] Tab **`audit_log`** — PRD §6.4:
      `timestamp, aktor_email, aksi, entitas, entitas_id, ringkasan_perubahan, ip_hash`
- [ ] **Pre-format kolom text**: `no_kk`, `nik`, `nik_kepala_keluarga`, `no_telepon*` → Format > Number > **Plain text** (cegah leading-zero rusak — PRD §8, non-negotiable)
- [ ] Reference sheets (opsional dulu): `ref_agama, ref_pendidikan, ref_pekerjaan, ref_hubungan_keluarga, ref_status_kawin, ref_status_rumah`

## Auth email+password (opsional)

- [ ] Generate hash: `npx tsx -e "import {hashPassword} from './src/lib/auth/password';console.log(hashPassword('passwordmu'))"`
- [ ] Isi `BOOTSTRAP_EMAIL` + `BOOTSTRAP_PASSWORD_HASH` di `.env.local`

## Backup (PRD §8)

- [ ] Pasang Apps Script trigger di spreadsheet: snapshot mingguan copy ke folder `/backup`

---

# TODO — Kode (belum dibangun, urut prioritas)

## M2 — API + React Query (lanjut sekarang)

- [x] `GET /api/v1/keluarga` (list, cache-served)
- [x] `GET /api/v1/keluarga/:id`
- [x] `PATCH /api/v1/keluarga/:id` — `If-Match: diperbarui_pada` → 409 (optimistic lock §8)
- [x] `PATCH /api/v1/warga/:id` — `If-Match` → 409 (optimistic lock §8)
- [x] `GET /api/v1/warga` — `?q=&status=&umur=`
- [x] Snapshot cache module-scope 60s TTL (§8) — sudah ada di `lib/cache.ts`
- [x] Axios instance `lib/api/client.ts` — envelope unwrap, 401/409 typed error, x-request-id (sudah ada)
- [x] React Query hooks `lib/queries/` (useWargaList, useKeluargaList, useKeluargaDetail, useWargaDetail, useUpdateKeluarga, useUpdateWarga)

## M3 — Form lengkap (sisa)

- [x] NIK self-validation §6.6 (cross-check tanggal lahir + jenis kelamin dari NIK, **warning bukan block**) — `lib/services/nik.ts` + inline di form
- [x] Multi-step wizard (Data KK → Anggota → Review)
- [x] Draft auto-save ke localStorage (debounced, §7.3) — `lib/hooks/use-draft.ts`
- [x] Edit KK (pakai PATCH + optimistic lock) — halaman `/keluarga/:id/edit` + daftar KK `/keluarga`, dialog 409 konflik
- [x] Field lengkap warga: pendidikan, pekerjaan, golongan darah, kewarganegaraan WNA (paspor/KITAS conditional) — enum PENDIDIKAN/GOLONGAN_DARAH/KEWARGANEGARAAN, WNA wajib paspor/KITAS (refine), field conditional di form

## M4 — Directory warga

- [x] Tabel `@tanstack/react-table` v9 (sort, pagination 20/hal) — `components/warga/warga-table.tsx`
- [x] Search box lintas nama/nik/no_kk/alamat (dari cache, 0 API call)
- [x] Filter status + umur via `nuqs` (URL query, shareable)
- [x] `NikMasked`, `StatusBadge`, `EmptyState` (components/shared)
- [x] Halaman detail warga `/warga/:id` + Flow D lifecycle (Pindah/Meninggal)
- [x] `POST /api/v1/warga/:id/status-tinggal` (Flow D, §7.5) + `setStatusTinggal` service + `statusTinggalSchema`

## M5 — Verification workflow

- [x] FSM status: DRAFT → MENUNGGU VERIFIKASI → TERVERIFIKASI / PERLU PERBAIKAN (`lib/services/status.ts`)
- [x] `POST /api/v1/verifikasi/:id` (verifikasi / minta perbaikan + catatan)
- [x] `GET /api/v1/verifikasi/antrian` + halaman `/verifikasi`
- [ ] Diff old→new saat review (sekarang cuma tampil data terkini)
- [x] `POST /api/v1/warga/:id/status-tinggal` (pindah/meninggal, Flow D) — lihat M4
- [x] Wire submit: entry pengurus → TERVERIFIKASI (§7.2), warga self-service → MENUNGGU. `createKeluarga(input, email, byPengurus)`

## M6 — Dashboard + export

- [x] `GET /api/v1/dashboard/ringkasan` (tiles: total KK, warga aktif, L/P, usia, menunggu verifikasi, belum diperbarui)
- [x] Dashboard tiles hidup (`components/dashboard/dashboard-tiles.tsx`)
- [x] `GET /api/v1/export?format=csv|xlsx` (exceljs). Tombol Ekspor di dashboard
- [ ] Export tulis `audit_log` (nunggu M7 audit writer)
- [ ] Nightly integrity job `POST /api/v1/cron/integritas` (dup NIK/KK, orphan warga, dll → sheet `data_issues`)

## M7 — Compliance

- [ ] `audit_log` writer di setiap mutasi (CREATE/UPDATE/VERIFY/REJECT/DELETE/EXPORT/VIEW_NIK)
- [ ] Role management `GET/PATCH /api/v1/users` (ketua only)
- [ ] Consent text final + halaman kebijakan PDP
- [ ] IP hash di audit log
- [x] Anti-spam form publik `/daftar-kk` (rate limit IP + honeypot + min-dwell) — `lib/rate-limit.ts`, lihat `docs/anti-spam-daftar-kk.md`
