# PRD eRTe — Fitur Testimoni (v1.0)

Status: Draft untuk review Udi
Tanggal: 2026-09-03

## 1. Ringkasan Eksekutif

Fitur testimoni memungkinkan warga dan pengurus yang sudah memakai eRTe menulis
ulasan singkat tentang aplikasi ini, dimoderasi pengurus, lalu ditampilkan di
halaman publik (`/`) sebagai bukti sosial. Remote git repo ini terhubung ke dua
akun (`asrudii/erte` dan `paguronerte/erte`) — mengindikasikan eRTe sedang/akan
ditawarkan ke RT lain, bukan cuma dipakai internal. Testimoni dari pengurus RT
yang sudah pakai adalah bukti sosial paling murah untuk meyakinkan RT lain buat
adopsi, tanpa perlu materi marketing terpisah.

## 2. Masalah yang Diselesaikan

Halaman publik eRTe (`src/app/page.tsx`) saat ini cuma berisi hero + daftar
layanan (`LAYANAN_PUBLIK`) — tidak ada bukti sosial. Calon RT lain yang mampir
ke halaman ini tidak punya cara melihat pengalaman pengguna nyata sebelum
memutuskan pakai. Testimoni mengisi celah itu tanpa perlu konten marketing yang
ditulis manual.

## 3. Keputusan Desain

- **Wajib login untuk menulis, beda dari alur pengaduan.** Pengaduan sengaja
  dibuka tanpa akun (§5.1 PRD Pengaduan), tapi testimoni sebaliknya — harus
  bisa dipertanggungjawabkan ke identitas nyata (nama + peran) karena akan
  tampil publik atas nama RT. Sumber: `session.user` dari `next-auth`, sama
  seperti alur `/surat/ajukan`.
- **Moderasi wajib sebelum tampil**, pola yang sama seperti `surat`/`pengaduan`
  (status `MENUNGGU` → `DISETUJUI`/`DITOLAK`). Ini konten yang mewakili RT di
  muka publik — tidak boleh auto-publish.
- **Nama tampilan bisa disamarkan.** Warga tetap harus login (identitas
  terverifikasi di sisi server), tapi boleh pilih tampil sebagai inisial/peran
  saja (mis. "Warga RT 03"), bukan nama lengkap — mengurangi keberatan privasi
  tanpa mengorbankan akuntabilitas internal.
- **Tanpa foto/lampiran.** googleapis saja sudah memakan 209 MB dari batas 250
  MB Vercel Hobby (§3.7/3.8 PRD Dokumen-Pengaduan). Foto lampiran pengaduan pun
  sudah sengaja ditunda karena kuota penyimpanan service account (§5.4). Alasan
  yang sama berlaku di sini, jadi testimoni teks saja.
- **Rating angka opsional (1–5), bukan wajib.** Testimoni tanpa rating tetap
  berguna sebagai kutipan; mewajibkan rating menambah friksi submit tanpa
  manfaat sebanding di skala kecil ini.

## 4. Alur Pengguna

**Warga/pengurus (login):**
1. Buka `/testimoni/kirim` (linked dari dashboard, bukan navbar utama).
2. Isi form: isi testimoni (textarea, maks ~500 karakter), rating (opsional,
   bintang 1–5), pilihan tampilan nama (nama asli / "Warga RT {rt}" / "Pengurus
   RT {rt}").
3. Submit → status `MENUNGGU`, tampil pesan "Terima kasih, testimoni kamu
   sedang ditinjau pengurus."
4. Bisa cek status testimoni sendiri di halaman yang sama (submit ulang
   diblokir kalau masih ada yang `MENUNGGU`/sudah `DISETUJUI` dalam 90 hari
   terakhir — lihat §8).

**Pengurus (Ketua/Sekretaris/Superadmin):**
1. `/testimoni/kelola` — antrean testimoni `MENUNGGU`, kartu di HP/tabel di
   desktop, pola sama seperti antrean surat & pengaduan.
2. Setujui atau tolak (tolak boleh tanpa alasan wajib — beda dari surat yang
   butuh `catatan_pengurus` eksplisit, karena testimoni tidak mem-block layanan
   apa pun ke warga).
3. Testimoni yang `DISETUJUI` otomatis `is_tampil = true`; pengurus bisa
   sembunyikan lagi kapan pun tanpa menghapus data (`is_tampil = false`) —
   misal kalau nanti dianggap kurang pas ditampilkan.

**Publik (tanpa login):**
- Halaman `/` menampilkan grid/carousel testimoni yang `DISETUJUI` dan
  `is_tampil = true` saja.

## 5. Model Data (Google Sheets)

Satu tab baru. Kolom `id` = ULID, konsisten dengan tab lain.

**Tab `testimoni`:**

`id_testimoni` · `email_penulis` · `nama_tampilan` · `mode_nama` · `role_penulis` · `isi_testimoni` · `rating` · `status_moderasi` · `dimoderasi_oleh` · `dimoderasi_pada` · `is_tampil` · `dibuat_pada` · `diperbarui_pada`

- `email_penulis` — identitas asli, **tidak pernah masuk respons API publik**
  (pola sama seperti `hp_pengadu` di §6 PRD Pengaduan). Dasar pengecekan rate
  limit dan kepemilikan (untuk halaman cek status sendiri).
- `mode_nama` — `asli` | `peran_rt` | `peran_pengurus`. `nama_tampilan`
  dihitung server saat submit (bukan user bebas isi teks nama), supaya tidak
  bisa dipakai menyamar jadi orang lain.
- `role_penulis` — snapshot peran user saat submit (`warga`/pengurus spesifik),
  dipakai buat badge di kartu testimoni ("Ketua RT", "Warga").
- `rating` — integer 1–5 atau kosong.
- `status_moderasi` — `MENUNGGU` → `DISETUJUI` / `DITOLAK`.
- Data pribadi (nama, isi tulisan bisa memuat cerita pribadi) → tunduk UU
  27/2022, sama seperti tab lain. Consent diambil implisit dari tindakan submit
  ke form yang judulnya sudah menyatakan "akan ditampilkan publik" — eksplisit
  ditulis di atas form, bukan checkbox terpisah (formnya sendiri sudah berupa
  pernyataan niat publish, beda dari data warga yang dikumpulkan untuk
  keperluan administrasi lalu *baru* berpotensi dipakai lain).

## 6. Endpoint

**Warga/pengurus login:**

| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/v1/testimoni` | Kirim testimoni baru |
| GET | `/api/v1/testimoni/saya` | Lihat status testimoni sendiri |

**Pengurus (Ketua/Sekretaris/Superadmin):**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/testimoni` | Antrean moderasi (filter status) |
| PATCH | `/api/v1/testimoni/{id}` | Setujui/tolak, toggle `is_tampil` |

**Publik (tanpa login):**

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/v1/publik/testimoni` | Daftar testimoni `DISETUJUI` + `is_tampil` (untuk landing page) |

## 7. UX — mengikuti preferensi yang sudah berlaku di eRTe

- **Mobile-first.** Kartu testimoni di landing page: swipe/scroll horizontal di
  HP, grid 3 kolom di desktop (konsisten dengan batas 1024px yang sudah
  diseragamkan — lihat commit `refactor(ui): seragamkan lebar kolom konten`).
  Antrean moderasi pengurus: kartu tap-able di HP, tabel di desktop.
- **Tanpa jargon.** Bukan "submit review" — labelnya "Bagikan pengalaman kamu
  pakai eRTe".
- **Field wajib** ditandai asterisk merah + `sr-only`, pola form yang sudah ada.
- **PublicHeader/PublicNavbar** dipakai untuk halaman `/testimoni/kirim`.
- Bintang rating pakai komponen sederhana (radio group 1–5 dengan ikon
  `lucide-react` `Star` — sudah jadi dependency, tidak nambah paket baru).

Halaman baru:

| Path | Untuk | Isi |
|---|---|---|
| `/testimoni/kirim` | Warga/Pengurus | Form kirim testimoni + status testimoni sendiri |
| `/testimoni/kelola` | Pengurus | Antrean moderasi |
| (bagian baru di `/`) | Publik | Grid/carousel testimoni disetujui |

## 8. Anti-abuse & Moderasi

- **Rate limit: 1 testimoni per user per 90 hari.** Cek `email_penulis` +
  `dibuat_pada` sebelum terima submit baru — cegah spam berulang dari akun
  yang sama tanpa perlu captcha (login sudah jadi gerbang).
- **Wajib login** (lihat §3) — beda dari pengaduan yang sengaja anon, karena
  testimoni akan tampil publik atas nama RT dan butuh akuntabilitas.
- **Moderasi wajib** sebelum `is_tampil` — mencegah testimoni asal/tidak pantas
  tampil ke publik tanpa direview.
- Tidak ada endpoint publik untuk *menulis* testimoni — hanya membaca yang
  sudah disetujui. Ini menutup vektor spam yang paling murah (submit anon
  massal).

## 9. Rencana Rilis

Satu fase saja — lingkupnya kecil dibanding fitur `surat`/`pengaduan`, tidak
perlu dipecah.

1. Tab sheet `testimoni` + skema Zod
2. Endpoint warga (submit, lihat status) + rate limit 90 hari
3. Endpoint pengurus (antrean moderasi + approve/reject + toggle tampil)
4. Endpoint publik (baca testimoni tampil)
5. Halaman `/testimoni/kirim` dan `/testimoni/kelola`
6. Section testimoni di landing page (`src/app/page.tsx`)

**Definisi selesai:** `next build` exit 0, tsc 0 error, biome bersih, vitest
lulus, dan pengujian nyata di browser terhadap situs live (bukan cuma lokal) —
sesuai pelajaran audit sebelumnya soal bug hidrasi yang cuma kelihatan di
deployment nyata.

## 10. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Testimoni berisi keluhan/isu sensitif RT | Tampil publik, memalukan RT | Moderasi wajib sebelum `is_tampil` |
| Warga merasa dipaksa kasih testimoni bagus | Testimoni terkesan tidak jujur/dipalsukan | Form sepenuhnya opsional, tidak ada prompt paksa/pengingat berulang |
| Spam submit berulang dari akun sama | Antrean moderasi penuh sampah | Rate limit 90 hari per akun (§8) |
| Nama asli tampil tanpa disadari user | Keberatan privasi setelah publish | `mode_nama` dipilih eksplisit saat submit, bukan default nama asli |

## 11. Yang Sengaja TIDAK Dikerjakan

- **Foto/lampiran** — kuota googleapis sudah ketat (§3 PRD Dokumen-Pengaduan).
- **Balasan/komentar publik atas testimoni** — menambah kompleksitas moderasi
  tanpa manfaat jelas di skala ini.
- **Dashboard analitik rating** — jumlah testimoni terlalu kecil di awal untuk
  agregasi bermakna; bisa ditambah nanti kalau volumenya sudah cukup.
- **Video testimoni** — di luar lingkup infrastruktur saat ini (tanpa upload
  file besar/CDN video).
- **Multi-bahasa** — eRTe hanya berbahasa Indonesia di semua halaman lain.
