# Panduan Pengurus — eRTe

Panduan untuk **pengurus RT** (sekretaris, ketua, superadmin) yang mengelola dan
memverifikasi data warga di aplikasi eRTe.

---

## 1. Masuk (login)

1. Buka aplikasi, ketuk **Masuk Pengurus** (atau langsung `/masuk`).
2. Masuk dengan **akun Google** yang sudah didaftarkan.
3. Setelah masuk, kamu diarahkan ke **Dashboard**.

> Akun baru **tidak otomatis** bisa mengakses data. Superadmin harus menyetujui
> dan memberi peran dulu (lihat bagian **Manajemen Akun**).

### Peran & hak akses
| Peran | Hak |
|-------|-----|
| **warga** | Hanya dashboard terbatas (bukan pengurus). |
| **sekretaris** | Lihat & kelola data KK/warga, verifikasi. |
| **ketua** | Sama seperti sekretaris. |
| **superadmin** | Semua + Manajemen Akun (menyetujui pengguna, atur peran). |

---

## 2. Navigasi

- **Di HP:** menu utama tampil sebagai **grid ikon** di beranda, dan menu penting
  (Dashboard, KK, Warga) ada di **bar bawah** layar. Tombol **Keluar** di pojok
  kanan atas.
- **Di desktop:** menu ada di **sidebar** kiri.

---

## 3. Dashboard

Menampilkan ringkasan real-time:
- **Total Kartu Keluarga**, **Warga Aktif**
- **Menunggu Verifikasi** (ketuk untuk langsung ke antrean)
- **Belum Diperbarui** (data > 12 bulan)
- **Demografi**: jumlah laki-laki/perempuan dan sebaran usia (balita/anak/dewasa/lansia)

---

## 4. Verifikasi KK baru

Warga yang mengisi lewat `/daftar-kk` masuk berstatus **Menunggu Verifikasi**.

1. Buka menu **Kartu Keluarga** → tab **Perlu Verifikasi** (atau ketuk tile
   "Menunggu Verifikasi" di dashboard).
2. Buka KK yang mau ditinjau, periksa datanya.
3. Pilih:
   - **Verifikasi** → status jadi **Terverifikasi**, data resmi tercatat.
   - **Minta Perbaikan** → tulis **catatan** apa yang perlu dibetulkan. Status jadi
     **Perlu Perbaikan**, warga bisa melihat catatan lewat Cek Status KK.

> KK yang dibuat langsung oleh pengurus (menu **Tambah KK**) otomatis **Terverifikasi**.

---

## 5. Mengelola data KK & warga

### Tambah KK manual
- Menu **Kartu Keluarga** → **Tambah KK**. Bisa isi manual, atau **isi otomatis dari
  foto KK** (jika fitur tersedia) lalu koreksi seperlunya.

> **Privasi:** untuk uji coba isi otomatis, **gunakan KK dummy**, jangan data warga asli —
> fotonya dikirim ke layanan pembaca otomatis di internet.

### Edit KK
- Buka KK → **Edit**. Kolom identitas (No. KK) tidak bisa diubah di sini.
- Kalau dua orang mengedit KK yang sama bersamaan, aplikasi menahan perubahan
  yang bentrok dan memberi tahu (kunci optimistik) — muat ulang lalu ulangi.

### Data warga & pencarian
- Menu **Warga**: tabel semua warga terverifikasi. Cari lewat nama/NIK/No.KK/alamat,
  filter status & umur. NIK ditampilkan **tersamar** demi privasi.

### Warga pindah / meninggal
- Buka detail warga → set **status tinggal** (Pindah/Meninggal) + tanggal + keterangan.
  Warga tersebut tidak lagi dihitung sebagai warga aktif, tapi riwayatnya tetap tersimpan.

---

## 6. Ekspor data

- Dari dashboard, tombol **Ekspor** mengunduh data dalam format **CSV** atau **XLSX**.

---

## 7. Manajemen Akun (superadmin)

- Menu **Manajemen Akun**: menyetujui pendaftar baru dan mengatur peran pengurus.
- Badge angka menandakan jumlah akun yang **menunggu persetujuan**.
- Akun baru tidak bisa mengakses data sebelum disetujui.

---

## 8. Catatan operasional

- Data disimpan di **Google Sheets**; aplikasi menyajikan salinan cache singkat
  (~60 detik) agar cepat. Perubahan mungkin butuh beberapa detik untuk tampil.
- **Nomor KK/NIK/telepon** di sheet harus berformat **teks biasa** (plain text)
  supaya angka 0 di depan tidak hilang. Jangan ubah format kolom itu.
- Jangan mengubah **nama kolom (baris header)** di spreadsheet — aplikasi mengenali
  kolom berdasarkan nama, bukan urutan.
