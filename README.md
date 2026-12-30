# Wargaaing — Sistem Informasi RT/RW

![Lisensi: Nonkomersial](https://img.shields.io/badge/lisensi-nonkomersial-important)
![Next.js](https://img.shields.io/badge/Next.js-16.3.1-black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Test](https://img.shields.io/badge/test-vitest-6da55f)
![Data](https://img.shields.io/badge/data-Google%20Sheets-34a853)


Wargaaing membantu warga mengajukan surat pengantar dari HP. Data diri terisi otomatis dari Kartu Keluarga yang sudah diverifikasi. Setelah pengurus menyetujui permohonan, warga bisa mencetak surat bernomor untuk ditandatangani dan dicap.

Pengurus RT/RW juga bisa mengelola data warga, iuran, kas, pengaduan, dan donasi. Data tersimpan di Google Sheets milik RT/RW.

**Source-available dengan lisensi nonkomersial** — gratis dipakai RT/RW dan organisasi
nirlaba, tidak untuk penggunaan komersial. Lihat [Lisensi](#lisensi).

## Tangkapan layar

Halaman publik, bisa dicoba tanpa akun (dari demo yang berjalan di
<https://wargaaing.asrud.my.id>):

| Beranda | Panduan |
|---|---|
| ![Beranda](docs/screenshots/beranda.png) | ![Panduan](docs/screenshots/panduan.png) |

Tampilan warga di HP:

| Beranda | Formulir data keluarga |
|---|---|
| ![Beranda di HP](docs/screenshots/beranda-hp.png) | ![Formulir KK](docs/screenshots/formulir-kk.png) |

Nama, logo, dan wilayah pada gambar mengikuti **branding tenant** — setiap RT/RW
mengaturnya sendiri dari menu Pengaturan, tanpa menyentuh kode.


## Kenapa Google Sheets?

Karena RT tidak punya tim IT. Sheets sudah mereka kenal, sudah mereka punya,
bisa dibuka dari HP, bisa di-backup, dan bisa diperiksa langsung kalau ada
angka yang dicurigai. Tidak ada vendor lock-in pada database, tidak ada tagihan
bulanan, dan tidak ada server yang bisa mati.

Konsekuensinya jujur: aplikasi ini **bukan** untuk data puluhan ribu warga.
Sheets punya batas baris dan kuota API. Untuk satu RT atau RW, ini cukup dan
jauh lebih mudah dirawat daripada Postgres yang tak ada yang bisa memperbaiki.

## Fitur

- **Data keluarga & warga** — Kartu Keluarga, anggota, NIK (disamarkan di UI),
  scan KK dengan AI untuk mengisi form
- **Kas & iuran warga** — buku kas append-only, koreksi lewat baris pembalik,
  bukan menimpa
- **Donasi per kegiatan** — terpisah dari kas RT; kontribusi diverifikasi
  pengurus, koreksi dengan storno
- **Surat keterangan** — template, nomor, QR verifikasi, cetak
- **Pengaduan warga** — kategori, tindak lanjut
- **Multi-RT** — satu deployment melayani beberapa RT, superadmin bisa
  menambah RT baru lewat `/rt`
- **Peran & status akun** — `warga`, `sekretaris`, `ketua`, `superadmin`;
  kewenangan ditentukan peran **dan** status akun (belum disetujui = belum
  berwenang)

## Tumpukan

Next.js (App Router) · TypeScript · Tailwind + shadcn/ui · React Query ·
Zustand · Zod · Auth.js v5 (Google) · Google Sheets API

## Menjalankan sendiri (self-host)

Prasyarat: Node.js 20+, sebuah Google Cloud project, dan satu Google Spreadsheet.

**1. Siapkan Google Cloud**

- Aktifkan **Google Sheets API** dan **Google Drive API**
- Buat **Service Account**, unduh kunci JSON-nya
- Aktifkan OAuth consent screen dan buat **OAuth client ID** (tipe: Web
  application). Tambahkan redirect URI:
  `http://localhost:3000/api/auth/callback/google` dan versi HTTPS domainmu
- Buat Google Spreadsheet baru, lalu **share ke email Service Account**
  sebagai **Editor**

**2. Siapkan aplikasi**

```bash
git clone https://github.com/asrudii/wargaaing.git
cd wargaaing
npm install --registry=https://registry.npmjs.org
cp .env.example .env
```

**3. Isi `.env`**

Setiap variabel sudah dijelaskan di `.env.example`. Yang **wajib**:

| Variabel | Isi |
|---|---|
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_URL` | `http://localhost:3000` |
| `NEXT_PUBLIC_BASE_URL` | Gunakan `http://localhost:3000` saat pengembangan. Sebelum build produksi, isi dengan URL HTTPS aplikasi tanpa garis miring di akhir agar QR surat dan tautan notifikasi mengarah ke domain yang benar. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | dari OAuth client |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `...@....iam.gserviceaccount.com` |
| `GOOGLE_PRIVATE_KEY_B64` | kunci privat, di-base64 |
| `SPREADSHEET_ID` | ID spreadsheet (bagian di antara `/d/` dan `/edit` di URL) |
| `SUPERADMIN_EMAILS` | emailmu — jadi superadmin saat login pertama |

`GOOGLE_PRIVATE_KEY_B64` — ambil kunci privat dari file JSON service account, lalu
base64-kan. Newline mentah merusak nilai env, jadi harus di-encode:

```bash
node -e 'const k=require("./kunci.json");console.log(Buffer.from(k.private_key).toString("base64"))'
```

Salin hasilnya (satu baris panjang) ke `GOOGLE_PRIVATE_KEY_B64`, lalu **hapus file
JSON-nya** — jangan pernah masuk repo.

**4. Jalankan**

```bash
npm run dev     # http://localhost:3000
```

Tab spreadsheet akan dibuat otomatis saat pertama dipakai.

## Perintah

| Perintah | Guna |
|---|---|
| `npm run dev` | server pengembangan |
| `npm run build` | build produksi |
| `npm run typecheck` | cek tipe (`next typegen` + `tsc --noEmit`) |
| `npm test` | seluruh test (vitest) |
| `npm run lint` | Biome |
| `npm run format` | rapikan format |
| `npm run tambah-rt` | daftarkan RT baru (mode multi-RT) |
| `npm run init-sheet` | siapkan tab keluarga, warga, dan users yang belum ada |

## Dokumentasi

`docs/` memuat PRD tiap modul dan panduan pemakaian:

- **`panduan-pengurus.md`** / **`panduan-warga.md`** — untuk pengguna akhir
- **`anti-spam-daftar-kk.md`** — pagar formulir publik
- **`lisensi.md`** — aturan pakai dan istilahnya, apa adanya
- **`PRD-*.md`** — rancangan tiap fitur beserta keputusannya

## Keamanan dan privasi

Aplikasi ini menyimpan **NIK, nomor Kartu Keluarga, dan data keluarga**. Kalau
kamu memakainya untuk warga sungguhan:

- NIK disamarkan di antarmuka, tapi **tetap tersimpan utuh** di spreadsheet
- Batasi akses spreadsheet hanya ke pengurus yang berhak
- Jangan pernah menaruh kredensial di repo — `.env` sudah diabaikan git
- Formulir publik (`/daftar-kk`, `/cek-kk`) tanpa login; lihat
  `docs/anti-spam-daftar-kk.md`
- Laporkan kerentanan sesuai `SECURITY.md`, **jangan** lewat issue publik

## Lisensi

**PolyForm Noncommercial License 1.0.0** — teks lengkap di `LICENSE`,
ringkasan dan alasannya di `docs/lisensi.md`.

Ringkasnya:

- **Boleh** self-host untuk RT/RW-mu sendiri, gratis, termasuk mengubahnya
- **Boleh** memakai di lingkungan internal organisasi nirlaba
- **Boleh** mempelajari, fork, mengubah, dan membagikannya
- **Tidak boleh** dipakai untuk kegiatan komersial apa pun — termasuk
  menjual layanan hosting tanpa lisensi komersial
- Nama **Wargaaing** dan logo/mereknya tidak termasuk dalam lisensi ini

Ini **bukan** lisensi open source menurut definisi OSI — ini
*source-available* dengan lisensi nonkomersial, dan itu disengaja: proyek ini
hidup dari layanan hosted bagi RT/RW yang tidak mau mengurus Sheets sendiri,
dan pembatasan itu yang membuatnya mungkin.

Butuh lisensi komersial? Hubungi **aseprudi.luqmanul@gmail.com**.
