# PRD — eRTe: Data Warga (MVP / Phase 1)

**Product:** eRTe — RT administration app for Indonesian neighborhoods
**Phase:** 1 of N — Manajemen Data Warga
**Version:** 1.0 (Draft)
**Date:** 15 August 2026
**Owner:** rudi
**Status:** For review

---

## 1. Context & Problem

An **RT (Rukun Tetangga)** is the smallest administrative unit in Indonesia — typically 30–200 households (KK). The RT chairman (*Ketua RT*) and secretary (*Sekretaris RT*) are unpaid volunteers who serve 3-year terms, yet they are the first point of contact for almost every citizen–government interaction: *surat pengantar*, domicile letters, *SKTM*, KTP/KK changes, *iuran*, census data, and emergency response.

Today, in most RTs, the citizen register (*data warga*) lives in one of these forms:

| Current state | Problem |
|---|---|
| A physical ledger (*buku induk warga*) | Single copy, unsearchable, lost/damaged, dies with the incumbent |
| A pile of photocopied KK in a folder | No aggregate view, no way to answer "how many balita in RT 03?" |
| An ad-hoc WhatsApp group + personal notes | Data scattered, no structure, privacy exposure |
| An Excel file on the secretary's laptop | Not shared, versions diverge, lost on handover |

**Core problems this phase solves:**

1. **P1 — Handover loss.** When the RT term changes, the data effectively resets. New pengurus re-collect everything door-to-door.
2. **P2 — No single source of truth.** The secretary, the treasurer, and the *Ketua* each have a different list of who lives in the RT.
3. **P3 — Every letter starts from zero.** *Surat pengantar* requires re-typing NIK, KK number, address, birth date — data that already exists on paper, three metres away, in a folder.
4. **P4 — Aggregate questions are unanswerable.** RW/Kelurahan asks for the number of *lansia*, *balita*, or eligible voters; the RT guesses.
5. **P5 — Data quality.** Handwritten NIKs are transcribed wrong. Nobody notices until a letter is rejected at the Kelurahan.

**Why now / why this feature first:** Data Warga is the *foundation table*. Every later module (*surat pengantar*, *iuran*, *pengumuman*, *kegiatan*) reads from it. Building surat pengantar first would mean building it on data that does not exist yet.

### Explicit non-goal for Phase 1

We are **not** replacing Dukcapil. eRTe is an *operational copy* of citizen data held by the RT for RT purposes. It is not authoritative, it does not sync with SIAK, and it does not issue legal identity documents.

---

## 2. Constraints (These Drive Every Decision Below)

| # | Constraint | Implication |
|---|---|---|
| C1 | **Zero recurring cost, permanently.** RT budgets are ~Rp 0 for software. Any monthly fee kills adoption. | Free tiers only. No managed DB. No paid auth. No SMS/OTP (costs money per message). |
| C2 | **No sysadmin.** The person who maintains this is a volunteer with a day job. | No servers to patch. No backups to configure manually. Deploy = git push. |
| C3 | **The data must survive the app.** If eRTe is abandoned in 2 years, the data must still be readable. | Storage format must be human-readable and openable without the app → **Google Sheets**. |
| C4 | **Mobile-first, low-end Android, patchy 4G.** Most warga and most pengurus will use a phone. | Small JS bundle, works on 3G, forms tolerate connection loss. |
| C5 | **Handles real personal data (NIK, KK, DOB).** Subject to UU No. 27/2022 (PDP). | Access control and audit logging are MVP requirements, not Phase 2 nice-to-haves. |
| C6 | **Low digital literacy on both sides.** | Bahasa Indonesia UI, no jargon, max ~7 fields visible at a time, forgiving validation. |

---

## 3. Users & Personas

### Persona A — Pak Ketua RT (Approver)
- 45–60, works full-time, does RT work at night and on weekends.
- Uses WhatsApp fluently, has never used a "dashboard."
- **Needs:** know who lives here; approve/reject submissions in <30 seconds each; not be the bottleneck.
- **Success looks like:** opens app on phone at 21:00, clears 5 pending verifications before bed.

### Persona B — Bu Sekretaris RT (Primary Operator)
- The one who actually types. Handles ~80% of data entry in the first month.
- **Needs:** bulk-enter families quickly from photocopied KK; find a warga in 3 seconds; export a list when Kelurahan asks.
- **Pain if we get it wrong:** if entering one KK takes >5 minutes, she goes back to the notebook.

### Persona C — Warga / Kepala Keluarga (Self-service submitter)
- Ranges from 22 to 80 years old. Digital comfort varies wildly.
- **Needs:** fill their family's data once, on their phone, without installing anything or creating a password.
- **Motivation is weak.** They will only do this if (a) the RT asks them in the WA group, and (b) it takes <10 minutes. Design for abandonment: save drafts.

### Persona D — Pengurus RW / Kelurahan (Read-only consumer, Phase 2+)
- Out of scope for Phase 1 beyond exported files.

### Roles & Permissions Matrix

| Capability | Warga | Sekretaris | Ketua RT | Super Admin |
|---|:--:|:--:|:--:|:--:|
| Submit/edit **own** family data | ✅ (own KK only) | ✅ | ✅ | ✅ |
| View own family data | ✅ | ✅ | ✅ | ✅ |
| View all warga (list + detail) | ❌ | ✅ | ✅ | ✅ |
| View full NIK (unmasked) | own only | ✅ | ✅ | ✅ |
| Verify / reject submission | ❌ | ✅ | ✅ | ✅ |
| Mark warga as pindah / meninggal | ❌ | ✅ | ✅ | ✅ |
| Export CSV/XLSX | ❌ | ✅ | ✅ | ✅ |
| Manage user roles | ❌ | ❌ | ✅ | ✅ |
| Access audit log | ❌ | ❌ | ✅ | ✅ |

> **Design note:** *Sekretaris* deliberately has verify rights. In a real RT, the Ketua is the bottleneck. Requiring his approval on every row will stall the rollout. Both can verify; the audit log records who did.

---

## 4. Scope

### 4.1 In Scope (Phase 1)

- **F1** — Household (KK) registration form: create, edit, view.
- **F2** — Family member (anggota keluarga) sub-form, repeatable, tied to a KK.
- **F3** — KK photo/scan upload (optional, to Google Drive).
- **F4** — Submission → verification workflow with revision loop.
- **F5** — Warga directory: search, filter, detail view (pengurus only).
- **F6** — Lifecycle events: mark *pindah*, *meninggal*, *pendatang baru*.
- **F7** — Dashboard with basic demographic counts.
- **F8** — Export to CSV / XLSX.
- **F9** — Google sign-in + role management.
- **F10** — Audit log of all writes.
- **F11** — Consent capture (PDP).

### 4.2 Out of Scope (Phase 1)

- Surat pengantar generation *(Phase 2 — but the data model is designed for it)*
- Iuran / payment tracking *(Phase 3 — see Risk R6, this breaks the Vercel Hobby terms)*
- Announcements, event calendar, complaint reporting
- WhatsApp bot / notifications *(no free reliable API)*
- OCR of KK photos *(free OCR on Indonesian KK is unreliable; revisit later)*
- Multi-RT / RW-level rollup *(the schema supports it; the UI does not)*
- Offline-first / PWA sync
- Native mobile app

---

## 5. Solution Overview

### 5.1 Architecture

```
┌──────────────────────────────────────────────────────────┐
│  Browser (mobile-first)                                  │
│  Next.js App Router · React Server Components · Tailwind │
└───────────────────────┬──────────────────────────────────┘
                        │ HTTPS
┌───────────────────────▼──────────────────────────────────┐
│  Vercel (Hobby, free)                                    │
│  ├─ Server Actions / Route Handlers  ← ALL writes here   │
│  ├─ Auth.js (NextAuth) · Google provider · JWT session   │
│  ├─ In-memory read cache (60s TTL)                       │
│  └─ Zod validation layer                                 │
└───────────────────────┬──────────────────────────────────┘
                        │ Service Account (JWT), server-side only
┌───────────────────────▼──────────────────────────────────┐
│  Google Workspace (free personal account)                │
│  ├─ Google Sheets  ← system of record                    │
│  │   keluarga · warga · users · audit_log · ref_*        │
│  └─ Google Drive   ← KK scan images (15 GB free)         │
└──────────────────────────────────────────────────────────┘
```

**The single most important architectural rule:** the Google Sheet is **never shared with end users**. It is shared only with the service account and one break-glass owner account. All access goes through the app, which enforces roles. If you share the sheet link with pengurus "for convenience," every access control in this document becomes decorative.

### 5.2 Why this stack (and what it costs)

| Component | Plan | Cost | Verified limit | Headroom at RT scale (200 KK / 800 warga) |
|---|---|---|---|---|
| Vercel | Hobby | Rp 0 | 100 GB transfer, 1M function invocations, 4 CPU-hrs/mo | ~0.1% of quota |
| Google Sheets API | Free | Rp 0 | 300 read + 300 write req/min per project; 60/min per user; **no daily cap** | Never approached |
| Google Sheets file | Free | Rp 0 | 10M cells per spreadsheet | 800 warga × 35 cols ≈ 28k cells |
| Google Drive | Free | Rp 0 | 15 GB | 200 KK scans @ 500 KB ≈ 100 MB |
| Auth.js + Google OAuth | Free | Rp 0 | 100 users before OAuth verification is needed | Fine; app stays in "testing"/internal use |
| Domain | vercel.app subdomain | Rp 0 | — | `rt03-kelurahanmu.vercel.app` |

**Two cost caveats to track:**

1. Google has stated that **exceeding Sheets API quotas is planned to incur Google Cloud billing charges later in 2026**. Staying *within* quota remains free. Our usage is orders of magnitude below the threshold, but set a Cloud Console quota cap at the free ceiling so an accidental loop can never generate a bill.
2. **Vercel Hobby is restricted to non-commercial personal use — and Vercel explicitly counts *soliciting donations* as commercial usage.** An RT citizen register is non-commercial and fine. The moment eRTe adds an *iuran* payment page or a donation link (Phase 3), the project must move to Pro (~$20/mo) or to an alternative host. **Decision required before Phase 3, not during it.** Mitigation: keep *iuran* as offline record-keeping only (cash received, marked paid by treasurer) with no payment processing and no donation solicitation, which keeps it non-commercial.

### 5.3 Why Sheets over a free Postgres tier

Free Postgres tiers (Supabase, Neon) are technically better databases. They were rejected because:

- Free Postgres tiers **pause inactive projects** — Supabase pauses a Free-plan project after 7 days of low activity (data is retained and restorable for up to 1 year, but the app is simply *down* until someone logs into a dashboard). An RT app is used in bursts — heavy for two weeks during data collection, then untouched for two months. That access pattern is exactly what free DB tiers punish, and "the app is broken" on the one day the Ketua needs it is how a volunteer product dies.
- Constraint C3: the data must outlive the app. A paused or expired Postgres instance is unreadable without technical intervention. A Google Sheet is readable by the Bu Sekretaris of 2029 with no technical help at all.
- Constraint C2: Sheets gives free versioning, free daily backup (Drive), and a free manual-edit escape hatch when the app has a bug.

**The trade-off we are accepting:** Sheets has no transactions, no unique constraints, no referential integrity, and no row-level locking. Section 7 specifies how we compensate. This is an explicit, informed trade — not an oversight.

---

## 6. Data Model

Five sheets in one spreadsheet, plus reference sheets. Row 1 is the header row in every sheet; the app resolves columns **by header name**, never by index, so inserting a column never breaks the app.

### 6.1 Sheet: `keluarga` (household / KK)

| Column | Type | Req | Validation / Notes |
|---|---|:--:|---|
| `id_keluarga` | string (ULID) | ✅ | App-generated PK. Never reuse. Never derive from row number. |
| `no_kk` | string(16) | ✅ | `^\d{16}$`. Stored as **text** (leading zeros!). Must be unique among active rows. |
| `nama_kepala_keluarga` | string | ✅ | |
| `nik_kepala_keluarga` | string(16) | ✅ | Must match the NIK of the member whose `status_hubungan` = "Kepala Keluarga" |
| `alamat` | string | ✅ | Street, house number |
| `blok_gang` | string | | Free text, e.g. "Blok C / Gang Mawar" |
| `rt` | string(3) | ✅ | Default from config |
| `rw` | string(3) | ✅ | Default from config |
| `kelurahan_desa` | string | ✅ | Default from config |
| `kecamatan` | string | ✅ | Default from config |
| `kabupaten_kota` | string | ✅ | Default from config |
| `provinsi` | string | ✅ | Default from config |
| `kode_pos` | string(5) | | `^\d{5}$` |
| `status_kepemilikan_rumah` | enum | ✅ | Milik Sendiri / Kontrak / Sewa / Menumpang / Rumah Dinas / Lainnya |
| `status_domisili_keluarga` | enum | ✅ | Warga Tetap / Warga Kontrak / Kos / Pendatang Sementara |
| `tanggal_mulai_domisili` | date | | ISO `YYYY-MM-DD` |
| `no_telepon_kk` | string | ✅ | Normalized to `+62…`. At least one contactable number per KK. |
| `email_kk` | string | | |
| `foto_kk_file_id` | string | | Google Drive file ID |
| `jumlah_anggota` | int | ✅ | **Derived** — recomputed on every write, never user-entered |
| `status_verifikasi` | enum | ✅ | See §7.1 |
| `catatan_verifikasi` | string | | Rejection reason, shown to submitter |
| `dibuat_oleh` / `dibuat_pada` | string / ISO ts | ✅ | |
| `diperbarui_oleh` / `diperbarui_pada` | string / ISO ts | ✅ | Also serves as the optimistic-lock token |
| `diverifikasi_oleh` / `diverifikasi_pada` | string / ISO ts | | |
| `consent_pdp` | bool | ✅ | Must be TRUE to submit |
| `consent_pada` | ISO ts | ✅ | |
| `is_aktif` | bool | ✅ | Soft delete. **Rows are never physically deleted.** |

### 6.2 Sheet: `warga` (individual)

Field selection follows the official *blangko Kartu Keluarga* (Permendagri 109/2019) but **deliberately omits fields an RT has no operational use for** — passport/ITAS dates, sponsor name, SK penetapan WNI, divorce certificate numbers, front/back academic titles. Collecting data you do not need is a PDP liability, not a feature.

| Column | Type | Req | Validation / Notes |
|---|---|:--:|---|
| `id_warga` | string (ULID) | ✅ | PK |
| `id_keluarga` | string (ULID) | ✅ | FK → `keluarga.id_keluarga` |
| `no_kk` | string(16) | ✅ | Denormalized for fast search/export |
| `nik` | string(16) | ✅ | `^\d{16}$`, unique among active rows. **Stored as text.** |
| `nama_lengkap` | string | ✅ | Uppercase-normalized on save, as on the KK |
| `jenis_kelamin` | enum | ✅ | Laki-laki / Perempuan |
| `tempat_lahir` | string | ✅ | |
| `tanggal_lahir` | date | ✅ | ISO. Not in the future. Age ≤ 120. |
| `agama` | enum | ✅ | Islam / Kristen / Katolik / Hindu / Buddha / Konghucu / Kepercayaan |
| `pendidikan_terakhir` | enum | ✅ | Tidak/Belum Sekolah … Strata III (9 official values) |
| `jenis_pekerjaan` | enum | ✅ | Official Dukcapil occupation list (~90 values) + "Lainnya" |
| `golongan_darah` | enum | | A / B / AB / O / A+ … / Tidak Tahu |
| `status_perkawinan` | enum | ✅ | Belum Kawin / Kawin Tercatat / Kawin Belum Tercatat / Cerai Hidup / Cerai Mati |
| `status_hubungan_dalam_keluarga` | enum | ✅ | Kepala Keluarga / Suami / Istri / Anak / Menantu / Cucu / Orangtua / Mertua / Famili Lain / Pembantu / Lainnya. **Exactly one "Kepala Keluarga" per KK.** |
| `kewarganegaraan` | enum | ✅ | WNI / WNA |
| `no_paspor` | string | | Only shown when `kewarganegaraan` = WNA |
| `no_kitas_kitap` | string | | Only shown when `kewarganegaraan` = WNA |
| `nama_ayah` | string | ✅ | |
| `nama_ibu` | string | ✅ | |
| `no_telepon` | string | | Adults only |
| `status_tinggal` | enum | ✅ | Tinggal di RT / Merantau / Pindah / Meninggal — **the field that makes the register stay true** |
| `tanggal_status_tinggal` | date | | Date of pindah/meninggal |
| `keterangan_status` | string | | e.g. "Pindah ke RT 05 Kel. Sukamaju" |
| `status_verifikasi` | enum | ✅ | Inherits from parent KK but can be overridden per-person |
| `dibuat_oleh` / `dibuat_pada` / `diperbarui_oleh` / `diperbarui_pada` | | ✅ | |
| `is_aktif` | bool | ✅ | Soft delete |

**Deliberately excluded from MVP:** `kelainan_fisik_mental`, `penyandang_cacat`, and any health/disability marker. Under UU No. 27/2022 these are ***data pribadi spesifik*** with a materially higher compliance bar (Art. 4). An RT genuinely benefits from knowing who needs evacuation assistance — so this is a **Phase 2 feature with its own separate, granular consent**, not a checkbox smuggled into the KK form.

### 6.3 Sheet: `users`

`email` (Google account, PK) · `nama` · `role` (warga / sekretaris / ketua / superadmin) · `id_keluarga_terkait` (links a warga login to their KK) · `is_aktif` · `dibuat_pada` · `login_terakhir`

Bootstrap: the first email listed in an environment variable becomes superadmin. Everyone else must be invited — **there is no self-service role escalation**.

### 6.4 Sheet: `audit_log`

`timestamp` · `aktor_email` · `aksi` (CREATE/UPDATE/VERIFY/REJECT/DELETE/EXPORT/VIEW_NIK) · `entitas` (keluarga/warga/users) · `entitas_id` · `ringkasan_perubahan` (JSON diff, values redacted to field names only) · `ip_hash`

Append-only. Never edited by the app. Retained indefinitely (it is cheap — one row is ~200 bytes).

### 6.5 Reference sheets

`ref_agama`, `ref_pendidikan`, `ref_pekerjaan`, `ref_hubungan_keluarga`, `ref_status_kawin`, `ref_status_rumah`. Loaded at build time and cached for 24 h. Kept in Sheets — not hardcoded — so the RT can adjust the occupation list without a redeploy.

### 6.6 Derived intelligence: NIK self-validation

An Indonesian NIK is structured: `PPKKCC · DDMMYY · SSSS` — 6 digits of area code, 6 digits of birth date (**where women have +40 added to the day**), 4 digits of sequence.

The app parses this and **cross-checks the entered `tanggal_lahir` and `jenis_kelamin` against the NIK**, warning on mismatch:

> ⚠️ NIK ini menunjukkan tanggal lahir 17-08-1985 dan jenis kelamin Laki-laki, tetapi data yang diisi berbeda. Mohon periksa kembali.

This is a **warning, not a hard block** — legacy NIKs issued before full SIAK standardization do exist, and blocking them would strand real people. This single check catches the majority of transcription typos at essentially zero implementation cost, and it is the highest-ROI feature in the entire MVP.

---

## 7. Key Flows

### 7.1 Verification state machine

```
                  ┌──────────┐
   warga saves →  │  DRAFT   │  visible only to submitter, editable freely
                  └────┬─────┘
                       │ submit
                  ┌────▼─────────┐
                  │  MENUNGGU    │  read-only for submitter
                  │  VERIFIKASI  │  appears in pengurus queue
                  └──┬────────┬──┘
          verify  ┌──┘        └──┐  reject (reason required)
        ┌─────────▼──┐      ┌────▼──────────┐
        │ TERVERIFIKASI │◄───┤ PERLU PERBAIKAN │ editable again by submitter
        └──────┬────────┘    └───────────────┘
               │ edit by warga → returns to MENUNGGU VERIFIKASI
               │ edit by pengurus → stays TERVERIFIKASI (logged)
               │ pindah / meninggal
        ┌──────▼──────┐
        │   ARSIP     │  is_aktif = FALSE, excluded from counts, retained
        └─────────────┘
```

**Rule that matters:** when a *warga* edits already-verified data, it drops back to `MENUNGGU VERIFIKASI` and the **previous verified values remain the ones used for letters** until re-approved. A citizen must never be able to silently change their own address on a document the RT has already vouched for.

### 7.2 Flow A — Pengurus bulk entry (the dominant Month 1 flow)

1. Login with Google → lands on Dashboard.
2. **"+ Tambah Keluarga"**.
3. **Step 1 — Alamat & Kepala Keluarga.** Address fields (RT/RW/Kelurahan/Kecamatan/Kota/Provinsi) are **pre-filled from config and collapsed** behind "Ubah alamat wilayah". This alone saves ~6 fields × 200 KK = 1,200 keystrokes of pure repetition.
4. **Step 2 — Anggota Keluarga.** A compact repeatable card. First member defaults to `status_hubungan` = Kepala Keluarga. "+ Tambah Anggota" duplicates the last member's `no_kk`, `alamat`, `nama_ayah`, `nama_ibu` as defaults — because siblings on one KK share them.
5. **Step 3 — Review.** Full-page summary, inline warnings (NIK mismatch, duplicate NIK, no Kepala Keluarga, member older than their parent).
6. Save → status `TERVERIFIKASI` immediately (pengurus entry is self-verifying — no queue).

**Target: under 4 minutes for a 4-person KK.** This number is the primary usability acceptance criterion. If entry is slower than the notebook, the product fails regardless of every other feature.

### 7.3 Flow B — Warga self-service

1. Ketua RT shares one link in the WhatsApp group.
2. Warga opens → "Masuk dengan Google" (no password to invent, no password to forget — this is why we do not build our own auth).
3. **First-time:** short explainer + **PDP consent screen** (§9.1). Consent is a real checkbox, not a pre-ticked one.
4. If their `no_kk` already exists in the register → the app shows the existing data and offers **"Ajukan Perbaikan"** rather than creating a duplicate.
5. Same 3-step form as Flow A, but address fields are editable and nothing is pre-filled from another family.
6. **Auto-save draft every 20 seconds** and on blur. Constraint C4: the connection *will* drop mid-form, and a 15-minute form that loses everything is a form that never gets filled twice.
7. Submit → `MENUNGGU VERIFIKASI` → confirmation screen with a plain-language explanation of what happens next.

### 7.4 Flow C — Verification

Pengurus opens **"Perlu Diverifikasi (5)"**. Each item is a card showing the submitted KK. For an update to existing data, changed fields are highlighted with old → new values so the reviewer reads a diff, not a form. Two buttons: **Verifikasi** / **Minta Perbaikan** (reason required, free text + common presets: "Foto KK tidak terbaca", "NIK tidak sesuai", "Ada anggota keluarga yang belum diisi").

### 7.5 Flow D — Lifecycle (the flow that determines whether this is still true in 2027)

A register is only valuable if it decays slowly. Three explicit actions on a warga detail page:

- **Tandai Pindah** → date + destination → `status_tinggal` = Pindah, `is_aktif` = FALSE
- **Tandai Meninggal** → date → same archival
- **Tambah Warga Baru / Pendatang** → creates a KK with `status_domisili_keluarga` = Pendatang

Plus a scheduled nudge: any KK not updated in **12 months** surfaces in a "Perlu Ditinjau" list on the dashboard. Not automated email (that needs a paid service) — just a visible counter that creates mild, persistent pressure.

### 7.6 Flow E — Search, export, dashboard

**Search:** single search box matching across `nama_lengkap`, `nik`, `no_kk`, `alamat`. Debounced 300 ms, served from the cached in-memory snapshot, so it is instant and costs zero API calls.

**Filters:** status verifikasi, jenis kelamin, age bracket (balita 0–5 / anak 6–17 / dewasa 18–59 / lansia 60+), status tinggal, status domisili, RT block.

**Dashboard tiles:** total KK · total warga aktif · L/P split · age brackets · pendatang · menunggu verifikasi · belum diperbarui >12 bulan.

**Export:** CSV and XLSX of the current filtered view. **Every export writes an `audit_log` row** — exports are the single largest data-leak vector in an app like this, and knowing who exported what, when, is the difference between an incident and a mystery.

---

## 8. Handling Sheets' Limitations

This section is the engineering core of the PRD. These are the known failure modes of using a spreadsheet as a database and the specific mitigation for each.

| Limitation | Failure it causes | Mitigation |
|---|---|---|
| **No transactions.** Writing a KK + 5 members = 6 operations. | Partial family saved if the function dies midway. | Use `spreadsheets.values.batchUpdate` / `batchUpdateByDataFilter` — one API call writes all rows atomically from the client's perspective. Never loop `append` per member. |
| **No row-level locking.** Two pengurus edit the same KK. | Silent lost update. | **Optimistic concurrency:** the client sends the `diperbarui_pada` it read. The server re-reads that cell; if it differs, the write is rejected with *"Data ini baru saja diubah oleh {nama}. Muat ulang untuk melihat perubahan terbaru."* Cheap, correct, and no lock to leak. |
| **No unique constraint.** | Duplicate NIK / duplicate KK. | Uniqueness checked in the server action against the cached index *and* re-checked against a fresh read immediately before write. At RT write volume (a few per hour) the residual race is negligible; the nightly integrity job (below) catches anything that slips. |
| **Row indices shift** when someone manually sorts or deletes a row in the Sheets UI. | Catastrophic data mismatch if the app stored row numbers. | The app **never** references rows by index. Every read/write resolves rows by `id_*` ULID. Sorting the sheet by hand is harmless. |
| **Column order changes** if someone inserts a column. | Field misalignment. | Columns resolved by header name at runtime, header row cached 24 h. |
| **Leading-zero destruction.** Sheets turns `0171…` into a number. | Corrupted NIK/KK — the single most likely real-world data bug in this design. | Write with `valueInputOption: RAW`, pre-format the NIK/KK/phone columns as **plain text**, and prefix-validate on read. Non-negotiable; test it explicitly. |
| **API quota** (300 req/min project, 60/min/user). | Throttling under load. | Read the entire dataset in **one** `values.batchGet` and cache in module scope for 60 s. All list/search/dashboard views serve from that snapshot → a page view costs 0 API calls. Realistic steady-state: <20 API calls/hour. |
| **Cold-start cache miss** on Vercel. | First request after idle is slow (~1.5 s). | Accept it. Show a skeleton loader. Not worth paying to fix. |
| **Someone edits the sheet by hand** and breaks an enum. | Invalid data in the register. | Validate on read; render unrecognized values with a ⚠️ badge rather than crashing. Never trust the sheet. |
| **Accidental deletion of the whole sheet.** | Total loss. | Drive version history (free) + a **weekly automated snapshot copy** into a `/backup` folder via Apps Script trigger (free, runs on Google's side, independent of Vercel). |

**Nightly integrity job** (Vercel Cron, free on Hobby — 100 cron jobs/project): scans for duplicate NIK, duplicate `no_kk`, orphaned `warga` with no parent `keluarga`, KK with zero or multiple "Kepala Keluarga", `jumlah_anggota` mismatches, and malformed NIK/date values. Writes findings to a `data_issues` sheet surfaced as a dashboard badge. This job is what keeps a schema-less store honest.

---

## 9. Compliance, Privacy & Security

### 9.1 UU No. 27/2022 (Pelindungan Data Pribadi)

Indonesia's PDP Law was enacted 17 October 2022 with a two-year transition, so it is fully in force. As of 2026 the dedicated supervisory body (**Lembaga/Badan PDP**) has still not been established — the delay has been challenged at the Constitutional Court and Kemkomdigi targets completion during 2026. **Practical reading: enforcement machinery is immature today, but the legal obligations exist now and an oversight body is coming.** Building compliance in now costs a few days; retrofitting it onto a register of 800 people later does not.

In this system the RT is the **Pengendali Data Pribadi** (data controller). Concrete obligations reflected in the design:

| Obligation | How eRTe implements it |
|---|---|
| Lawful basis / consent | Explicit consent screen before first submission; `consent_pdp` + `consent_pada` stored per KK. Pengurus-entered records capture consent at the next contact — tracked as a data-quality gap, not ignored. |
| Purpose limitation | Consent text states the specific purposes: RT administration, letter issuance, emergency contact, statistical reporting to RW/Kelurahan. Nothing else. |
| Data minimization | KK fields with no RT use case are deliberately excluded (§6.2). Specific personal data (health/disability) excluded from MVP entirely. |
| Access rights | Every warga can view their own family's data at any time via their login. |
| Rectification | "Ajukan Perbaikan" flow (§7.3). |
| Erasure | Request via pengurus → `is_aktif` = FALSE + PII fields overwritten with `[DIHAPUS]`, audit row retained. Note: RT administrative records also carry a legitimate retention interest; the app records the request and the action taken. |
| Security | Sheet never shared publicly; service-account access only; role-based access in-app; NIK masked to `3204••••••••1234` in list views, unmasked only on detail view by pengurus, with a `VIEW_NIK` audit entry. |
| Breach notification | Runbook documented: 3×24 hours to notify affected individuals and the authority. Audit log is what makes scope determinable. |
| Accountability | Full append-only audit log. |

**Explicit residual risk:** citizen data is stored on Google infrastructure (servers outside Indonesia). UU PDP permits cross-border transfer where the destination has adequate protection or the controller obtains consent. This should be **stated plainly in the consent text** rather than glossed over. If the RT is uncomfortable with this, the alternative is a locally-hosted spreadsheet with all the availability and handover problems this project exists to solve — a real trade-off for the Ketua RT to decide knowingly, not a decision to be made silently by the developer.

### 9.2 Security requirements

- All secrets (service account JSON, spreadsheet ID) in Vercel environment variables. **Never** in the repo — a leaked service-account key is a full dump of every NIK in the RT.
- Service account granted access to *only* this one spreadsheet and one Drive folder.
- Every server action re-checks the session role server-side. Client-side role checks are UI only.
- Rate limit write endpoints (10 writes/min/user) to blunt scripted abuse.
- Uploaded KK images stored in a **non-public Drive folder**, served via short-lived signed URLs, never via `anyone-with-link`.
- Repository **private**. A public repo of an RT citizen-register app invites targeted probing.

---

## 10. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | First contentful paint <2.5 s on 3G / low-end Android. Search results <300 ms (cache-served). Form save <2 s. |
| Capacity | Designed for 1 RT: ≤500 KK, ≤2,000 warga. Sheets ceiling is ~50× that. |
| Availability | Best-effort. No SLA. Acceptable: the RT can fall back to the Sheet directly (constraint C3 paying off). |
| Browser support | Chrome/Android ≥ 2 years old, Safari iOS ≥ 15. |
| Language | 100% Bahasa Indonesia UI, including all error messages. No English strings visible to users. |
| Accessibility | Minimum 16 px body text (older users), ≥44 px touch targets, WCAG AA contrast, labels never placeholder-only. |
| Bundle | <200 KB JS on first load. Server Components by default; client components only for the form. |
| Backup | Drive version history + weekly Apps Script snapshot copy. |

---

## 11. Success Metrics

**Primary (adoption — measured at day 90):**

| Metric | Target |
|---|---|
| % of RT households registered | ≥ 85% |
| % of registered KK verified | ≥ 90% |
| Median time to enter one 4-person KK (pengurus) | ≤ 4 min |
| Warga self-service completion rate (started → submitted) | ≥ 60% |

**Secondary (quality & health):**

| Metric | Target |
|---|---|
| Duplicate NIK in active rows | 0 |
| Records flagged by nightly integrity job | < 2% of rows |
| Median verification turnaround | < 48 hours |
| Data completeness (required fields filled) | > 98% |

**Leading indicator of real value (the one that predicts Phase 2 success):** once *surat pengantar* ships, **time to produce a letter should fall from ~15 minutes to under 60 seconds.** If Phase 1's data is good, this is nearly automatic. If it is not, Phase 2 cannot be built at all. Phase 1's true acceptance test is whether Phase 2 becomes easy.

**Anti-metric — watch for failure:** if after 60 days >40% of records were entered by the Sekretaris alone rather than by warga, self-service has failed and the product is just a nicer spreadsheet for one overworked volunteer. Response: shift effort to a *Ketua-led collection event* (RT meeting with a QR code and someone helping on the spot) rather than building more features.

---

## 12. Milestones

| Milestone | Deliverable | Est. |
|---|---|---|
| M0 — Setup | Google Cloud project, service account, spreadsheet with all sheets + headers + text-formatted NIK columns, Next.js scaffold, Vercel deploy, Google auth working | 3 days |
| M1 — Data layer | Sheets repository module: batchGet read, batchUpdate write, header resolution, cache, optimistic locking, Zod schemas | 4 days |
| M2 — Forms | 3-step KK form, repeatable member cards, validation, NIK cross-check, draft auto-save | 6 days |
| M3 — Directory | List, search, filters, detail view, NIK masking, lifecycle actions | 4 days |
| M4 — Workflow | Submit → verify → revise, notification badges, audit log writes | 3 days |
| M5 — Dashboard & export | Tiles, CSV/XLSX export, nightly integrity cron | 3 days |
| M6 — Compliance & polish | Consent flow, role management UI, empty/error states, Indonesian copy pass, mobile QA on a real low-end device | 4 days |
| M7 — Pilot | Deploy for one real RT, enter 20 KK with the actual Sekretaris watching, fix what breaks | 1 week |

**~5–6 weeks of part-time evening work.** M7 is not optional. The 20-KK pilot with the real Sekretaris will surface more usable insight than the preceding six milestones combined.

---

## 13. Risks

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|:--:|:--:|---|
| R1 | **Warga don't fill the form.** Weak motivation, low digital literacy. | High | High | Assume it. Design pengurus bulk entry as the primary path (Flow A), self-service as a bonus. Pair the launch with a physical RT meeting. |
| R2 | **Leading zeros corrupt NIK/KK.** | High if untested | High | RAW write mode + plain-text column format + explicit test case. Verify at M1, not M7. |
| R3 | **Sheet shared for "convenience"**, bypassing all access control. | Medium | Very High | Document the rule prominently; give pengurus everything they need in-app (especially export) so the temptation never arises. |
| R4 | **Key-person risk:** the Google account owner is one person. If they leave the RT or lose access, the data is gone. | Medium | Very High | Use a **dedicated RT Google account** (`rt03.kelurahanX@gmail.com`) whose credentials are held by the Ketua RT, not a personal account. Document handover in the RT's own records. This is the single most under-appreciated risk in the whole project. |
| R5 | **Google changes Sheets API pricing** (charges for over-quota planned later in 2026). | Medium | Low | We are far under quota; set a hard quota cap in Cloud Console so no bill can ever be generated. |
| R6 | **Vercel Hobby non-commercial clause** — donations/payments count as commercial. | Low now, **High at Phase 3** | Medium | Keep *iuran* as offline record-keeping with no payment processing. Revisit hosting before any payment or donation feature ships. |
| R7 | **Data goes stale** — the register is accurate for 6 months, then rots. | High | High | Flow D lifecycle actions + the "not updated in 12 months" dashboard counter + an annual verification drive tied to the *Agustusan* / RT meeting cycle. |
| R8 | **Data breach** — NIK of 800 people is a real identity-theft asset. | Low | Very High | §9.2 controls; private repo; masked NIK; audited exports; documented breach runbook. |
| R9 | **Scope creep to a "super app"** before Phase 1 is adopted. | High | Medium | Section 4.2 is binding. No Phase 2 work starts before the 85% registration target is met. |
| R10 | **Developer abandonment** — this is volunteer work too. | Medium | Medium | Constraint C3 is the insurance: even with the app dead, the Sheet remains a complete, readable, usable register. This is the strongest argument for the entire architecture. |

---

## 14. Open Questions

1. **One RT or many?** The schema carries `rt`/`rw` on every row, so multi-RT is possible later — but should Phase 1 ship a single-tenant deploy per RT (simplest, and each RT owns its own data — best for privacy), or a shared instance? *Recommendation: single-tenant per RT. Duplicating a Vercel project is free; a shared instance creates a cross-RT breach surface for zero benefit.*
2. **Do we collect KK scan photos at all in MVP?** They are the highest-value verification artifact and the highest-risk asset in the system. *Recommendation: yes, but optional, non-public Drive folder, deletable after verification.*
3. **Who is the pilot RT?** Needed before M7 — ideally one where you personally know the Sekretaris.
4. **Consent for pengurus-entered records** — how do we obtain it for the ~85% of records entered from photocopied KK without the warga present? *Options: (a) a signed paper consent collected at the RT meeting, (b) a "claim your data" link sent via WA where consent is captured on first login. Recommendation: (a) for the initial bulk load, (b) ongoing.*
5. **Should warga see other warga?** Currently no. A neighborhood directory (name + house number only, no NIK) has genuine community value but changes the privacy posture materially. *Recommendation: out of MVP; if requested later, make it opt-in per household.*

---

## 15. Phase Roadmap (Direction Only)

| Phase | Module | Depends on | Note |
|---|---|---|---|
| **1** | **Data Warga** | — | *This document* |
| 2 | Surat Pengantar | Phase 1 data | Templates → auto-fill from `warga` → PDF + sequential letter numbering + issuance log. **The payoff phase** — this is what makes the RT feel the value. |
| 2.5 | Data kerentanan (lansia, disabilitas, ibu hamil, balita) | Phase 1 | Separate granular consent; *data pribadi spesifik* under UU PDP. Real emergency-response value. |
| 3 | Iuran & Kas RT | Phase 1 | Record-keeping only, no payment processing (see R6). Treasurer marks cash received. |
| 4 | Pengumuman & Agenda | Phase 1 | Notice board + event calendar. |
| 5 | Laporan & Rekap ke RW | Phases 1–4 | One-click monthly/annual reports for Kelurahan. |
| 6 | Lapor Warga | Phase 1 | Complaints/incident reporting with status tracking. |

---

## Appendix A — Sources

- [UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi — JDIH BPK RI](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)
- [Lembaga Pelindungan Data Pribadi Tak Kunjung Dibentuk, UU PDP Digugat ke MK — Hukumonline](https://www.hukumonline.com/berita/a/lembaga-pelindungan-data-pribadi-tak-kunjung-dibentuk--uu-pdp-digugat-ke-mk-lt69fd48eb0ba0d/)
- [Kemkomdigi targetkan pembentukan Badan PDP rampung 2026 — ANTARA](https://jatim.antaranews.com/berita/1031282/kemkomdigi-targetkan-pembentukan-badan-pdp-rampung-2026)
- [Permendagri No. 109 Tahun 2019 (formulir & blangko dokumen kependudukan)](https://disdukcapil.karokab.go.id/wp-content/uploads/2021/01/Permendagri-109-Tahun-2019.pdf)
- [Blangko Kartu Keluarga — Disdukcapil Kota Bandar Lampung](https://disdukcapil.bandarlampungkota.go.id/uploads/media/52eb5db89d9fd4eeae8de9c835e2b286.pdf)
- [Google Sheets API — Usage limits](https://developers.google.com/workspace/sheets/api/limits)
- [Supabase — Free plan project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Vercel — Limits](https://vercel.com/docs/limits)
- [Vercel — Fair Use Guidelines (commercial usage)](https://vercel.com/docs/limits/fair-use-guidelines)
