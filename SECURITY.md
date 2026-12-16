# Kebijakan Keamanan

## Melaporkan kerentanan

**Jangan** buka issue publik untuk masalah keamanan. Aplikasi ini menyimpan
NIK, nomor Kartu Keluarga, dan data keluarga warga sungguhan — issue publik
memberi tahu penyerang sebelum ada perbaikan.

Kirim ke **aseprudi.luqmanul@gmail.com** dengan:

- Deskripsi masalah dan dampaknya
- Langkah mereproduksi (request/URL, bukan tangkapan layar saja)
- Versi/commit yang kamu uji
- Saran perbaikan, kalau ada

Kami beri kabar diterima dalam **3 hari kerja**, dan kabar perbaikan dalam
**14 hari kerja**. Kami akan menyebut jasamu di catatan rilis kalau kamu mau.

## Cakupan

**Termasuk:**

- Kebocoran data lintas RT, atau lintas RW (satu RT/RW membaca data yang lain)
- Warga membaca data yang seharusnya hanya untuk pengurus, atau sebaliknya
- **Peningkatan kewenangan**: berperan `warga` bisa menyetujui akun, menghapus
  akun, mengubah peran, atau menulis ke buku kas
- Akun berstatus `pending`/`ditolak` bisa mengakses data RT
- NIK atau data pribadi muncul **utuh** di HTML/RESPONS API yang seharusnya
  tersamar
- Menulis ke Google Sheets tanpa sesi yang sah (termasuk lewat endpoint publik)
- Kredensial (`.env`, kunci service account) terbaca dari repo atau respons API

**Tidak termasuk:**

- Aplikasi demo yang sengaja dijalankan dengan data palsu, tanpa kredensial asli
- Serangan yang memerlukan akses fisik ke perangkat pengurus
- Spam/laporan kelengkapan formulir publik tanpa dampak keamanan (kirim sebagai
  issue biasa — lihat `docs/anti-spam-daftar-kk.md`)
- Layanan pihak ketiga (Google Sheets, Vercel) — laporkan ke pihak terkait
- Temuan dari pemindai otomatis tanpa bukti dampak

## Yang kami minta

- **Jangan** mengakses, mengubah, atau menghapus data warga sungguhan. Pakai
  spreadsheet milikmu sendiri.
- **Jangan** melakukan uji beban atau pemindaian agresif ke instance produksi
  siapa pun
- Beri kami waktu memperbaiki sebelum mengumumkan

## Kalau kamu memakai (self-host)

Kamu bertanggung jawab atas kredensial dan data di instance-mu. Dua hal yang
paling sering salah:

1. **Kredensial ikut ter-commit.** `.env`, kunci service account JSON, dan
   `SPREADSHEET_ID` tidak boleh masuk repo. `.gitignore` sudah menutup `.env`,
   tapi periksa lagi sebelum push — sekali masuk riwayat, harus ditulis ulang.
2. **Formulir publik tanpa pagar.** `/daftar-kk` dan `/cek-kk` terbuka tanpa
   login. `docs/anti-spam-daftar-kk.md` menjelaskan pagarnya. Instance dengan
   pagar longgar akan diisi data sampah sampai spreadsheet penuh.

Laporkan masalah keamanan **pada kode** ke alamat di atas. Masalah pada
instance-mu sendiri (kredensial bocor, spreadsheet salah share) bukan cakupan
repo ini.
