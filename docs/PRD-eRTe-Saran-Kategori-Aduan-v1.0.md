# PRD eRTe — Saran Kategori & Urgensi Aduan (AI) (v1.0)

Status: Draft untuk review Udi
Tanggal: 2026-09-05

## 1. Ringkasan Eksekutif

Form aduan publik (`/pengaduan`, komponen `PengaduanForm`) mewajibkan warga
memilih sendiri **kategori** (8 pilihan) dan **urgensi** (3 pilihan) sebelum
kirim. Fitur ini menambah tombol "Sarankan otomatis" yang mengirim isi aduan
ke AI (infra yang sama dengan `scan-kk`, cuma teks bukan gambar) dan mengisi
kedua field itu — warga tetap bisa ubah sebelum kirim. Tujuannya kategori yang
lebih akurat buat pengurus, bukan menghilangkan pilihan warga.

## 2. Masalah yang Diselesaikan

Warga awam sering tidak tahu aduannya masuk kategori mana, dan ujung-ujungnya
pilih **"Lainnya"** — kategori itu jadi keranjang sampah yang bikin pengurus
harus buka satu-satu buat tahu isinya sebelum bisa rute ke penanggung jawab
yang benar. Urgensi juga sering under/over-estimated oleh warga (semua ditulis
"Tinggi" atau semua "Sedang") karena tidak ada acuan.

## 3. Keputusan Desain

- **Tombol eksplisit, bukan auto-fire saat mengetik.** Beda dari `scan-kk`
  yang dipicu submit foto (jelas niatnya), text box aduan berubah tiap
  keystroke — auto-fire per keystroke/blur akan memanggil AI puluhan kali per
  isian. Tombol "Sarankan otomatis" (aktif setelah `isi_aduan` ≥ 20 karakter,
  syarat sama dengan validasi Zod) membuat pemanggilan AI jadi tindakan
  sadar, sekaligus alami membatasi biaya.
- **Saran, bukan keputusan.** Field `kategori`/`urgensi` tetap `<Select>`
  yang bisa diubah bebas setelah disarankan — AI mengisi nilai awal, tidak
  mengunci pilihan. Tidak ada indikator "sudah dikoreksi AI" dikirim ke
  server; kategori final yang tersimpan selalu yang dipilih warga saat submit,
  sama seperti sekarang.
- **Endpoint publik terpisah, rate limit sendiri lebih ketat dari submit.**
  Endpoint ini murni bantu-isi form, tidak menghasilkan data tersimpan, jadi
  lebih rawan disalahgunakan sebagai "AI teks gratis" tanpa perlu benar-benar
  mengirim aduan. Rate limit per-IP dibuat terpisah dari
  `RATE_LIMIT`/`RATE_WINDOW_MS` milik `/publik/pengaduan` (§8).
- **Reuse penuh infra AI yang ada** (`getEffectiveAiSettings`,
  `parseOpenAiResponse`, `extractMessageContent`, `extractJsonObject` dari
  `src/lib/ai/parse.ts`) — pemanggilan sama seperti `scan-kk`, cuma payload
  `messages` isinya teks aduan, bukan `image_url`. Tidak ada dependency baru.
- **Tidak ada perubahan skema data.** `kategori`/`urgensi` yang tersimpan ke
  sheet `pengaduan` tetap persis seperti sekarang — AI cuma mengisi state form
  di client sebelum submit. Nol migrasi.

## 4. Alur Pengguna

1. Warga menulis `isi_aduan` di form (`/pengaduan`).
2. Setelah ≥20 karakter, tombol **"Sarankan kategori & urgensi"** aktif
   (sebelumnya disabled dengan tooltip "Tulis dulu minimal 20 huruf").
3. Klik tombol → loading spinner di tombol (pola sama seperti tombol Kirim,
   `Loader2` dari lucide-react yang sudah dipakai).
4. AI balas `{ kategori, urgensi, alasan_singkat }` → `<Select>` kategori dan
   urgensi ter-update ke nilai itu, plus baris kecil abu-abu di bawah field
   menampilkan `alasan_singkat` (mis. "Terkait jalan rusak — kategori Jalan &
   Drainase, urgensi Tinggi karena disebut membahayakan pengendara").
5. Warga boleh ubah manual kalau tidak setuju, lalu submit seperti biasa —
   tidak ada perubahan di alur submit yang sudah ada.
6. Kalau AI gagal/timeout: toast singkat "Saran otomatis tidak tersedia,
   pilih manual" — form tetap bisa diisi & dikirim manual sepenuhnya (AI
   adalah bantuan opsional, bukan gerbang wajib).

## 5. Model Data

**Tidak ada perubahan.** Tidak ada tab/kolom baru di Google Sheets. Saran AI
murni transien di client, tidak pernah disimpan sebagai field terpisah — hanya
`kategori`/`urgensi` hasil pilihan akhir warga yang masuk ke `pengaduanCreateSchema`
seperti sekarang.

## 6. Endpoint

**Publik (tanpa login), baru:**

| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/v1/publik/pengaduan/saran` | Body `{ isi_aduan: string }` (≥20, ≤2000 char, sama batas Zod dengan submit) → balas `{ data: { kategori, urgensi, alasan_singkat } }` |

Tidak menyentuh endpoint `/publik/pengaduan` (submit) yang sudah ada sama
sekali — murni tambahan, nol risiko regresi ke alur submit yang sudah stabil.

## 7. UX

- Tombol "Sarankan kategori & urgensi" ditaruh tepat di bawah textarea
  `isi_aduan`, di atas field kategori/urgensi (urutan logis: tulis dulu, baru
  disarankan, baru cek pilihannya).
- **Bukan tombol utama** (`variant="outline"` atau `"secondary"`, bukan warna
  aksen) — tombol Kirim tetap satu-satunya CTA utama, ini cuma pembantu.
- Alasan singkat dari AI ditampilkan sebagai teks kecil (`text-muted-foreground
  text-xs`), bukan alert/banner — informatif tapi tidak mengganggu.
- Tidak ada halaman baru. Semua perubahan di `PengaduanForm` yang sudah ada.

## 8. Anti-abuse & Biaya

- **Rate limit 8 saran / 10 menit per IP** (`saran-aduan:{ip}`) — lebih longgar
  dari submit (3/10 menit) karena tidak menyentuh data warga, tapi tetap
  dibatasi supaya endpoint ini tidak jadi "AI teks gratis" murni.
- **Tanpa honeypot/min-dwell** — endpoint ini tidak menyimpan data dan tidak
  perlu deteksi bot form-spam seperti `/publik/pengaduan`; rate limit IP saja
  cukup untuk menahan biaya.
- **Batas panjang input 2000 karakter** — sama dengan `isi_aduan` max di Zod,
  cegah payload raksasa yang menghabiskan token.
- **`temperature: 0`, `max_tokens` kecil** (respons cuma 2 field + alasan
  singkat, jauh lebih murah dari `scan-kk` yang butuh 4096 token untuk KK
  penuh).
- Memakai kredit AI milik RT (config default superadmin, sama seperti
  pemanggil anonim di `scan-kk`) — biaya per panggilan kecil, tapi tetap
  bagian dari kuota yang sama, jadi rate limit di atas juga melindungi kuota
  AI dipakai fitur lain.

## 9. Rencana Rilis

Satu fase, kecil:

1. `src/app/api/v1/publik/pengaduan/saran/route.ts` — endpoint baru, reuse
   `src/lib/ai/parse.ts` dan `getEffectiveAiSettings`
2. Rate limiter terpisah (`saran-aduan:{ip}`, 8/10 menit)
3. Tombol + state loading di `PengaduanForm`
4. Tampilan alasan singkat di bawah field

**Definisi selesai:** `next build` exit 0, tsc 0 error, biome bersih, vitest
lulus (test baru untuk parsing respons AI kategori/urgensi, pola sama seperti
test yang sudah ada untuk `pengaduan.ts`), dan uji nyata di browser terhadap
situs live.

## 10. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| AI saranin kategori/urgensi salah | Warga percaya buta, submit tanpa cek | Field tetap `<Select>` yang bisa diubah bebas + alasan singkat ditampilkan supaya warga bisa menilai masuk akal atau tidak |
| Endpoint disalahgunakan buat generate teks bebas (bukan buat aduan) | Kuota/biaya AI RT terkuras tanpa manfaat | Rate limit ketat (§8) + prompt sistem membatasi output ke JSON kategori/urgensi/alasan saja, model tidak diminta menjawab pertanyaan bebas |
| Provider AI belum dikonfigurasi RT (baru pasang eRTe) | Tombol saran selalu gagal | Gagal dengan pesan jelas + form tetap bisa dipakai manual sepenuhnya (§4 poin 6) — bukan hard dependency |

## 11. Yang Sengaja TIDAK Dikerjakan

- **Auto-submit tanpa review warga** — AI cuma mengisi field, keputusan akhir
  submit tetap di warga.
- **Menyimpan histori saran AI** — tidak ada nilai audit untuk field yang
  cuma bantu-isi form, beda dari data warga/surat yang memang perlu jejak.
- **Menerapkan pola yang sama ke form lain** (`/daftar-kk` dsb.) di PRD ini —
  kalau terbukti berguna di aduan, jadi PRD terpisah untuk form lain, bukan
  digabung sekarang.
