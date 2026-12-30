# Berkontribusi ke Wargaaing

Terima kasih. Baca ini dulu sebelum membuka PR — ada satu hal di bagian CLA yang
bisa menghemat waktumu.

## Hal terpenting: lisensi dan CLA

Wargaaing memakai **PolyForm Noncommercial License 1.0.0** (`LICENSE`) —
source-available dengan lisensi nonkomersial, bukan open source menurut
definisi OSI. Proyek ini menghidupi dirinya dari layanan hosted bagi RT/RW, dan
itu hanya mungkin kalau pemegang hak cipta memegang hak atas **seluruh** kode.

Konsekuensinya: kami **tidak bisa** menerima patch tanpa perjanjian hak cipta.
Kalau kami terima, kamu tetap pemegang hak atas kodemu, dan kami kehilangan
kemampuan mengubah lisensi di kemudian hari — termasuk menjalankan layanan
hosted. Ini jebakan nyata, bukan formalitas.

**Karena itu, semua PR harus menyertakan pernyataan ini di deskripsinya:**

> I agree to the Contributor License Agreement: I assign to PT Moga Inovasi Indonesia
> the copyright in this contribution, and I confirm I have the right to do so.

Kalau kamu **tidak** setuju — itu keputusan yang sah, dan kami hormati. Laporkan
masalah atau usulkan perbaikan lewat issue; kami kerjakan sendiri. Jangan kirim
patch tanpa perjanjian.

Kode dari agen AI: kamu tetap bertanggung jawab atasnya. Pastikan kamu berhak
atas hasilnya dan sudah meninjau sendiri sebelum mengirim.

## Sebelum mulai

Untuk perubahan besar (fitur baru, mengubah alur yang ada, mengubah bentuk
data), **buka issue dulu**. Repo ini memakai alur "rancangan dulu, baru kode":
perubahan besar ditulis sebagai dokumen di `docs/PRD-*.md`, ditinjau, baru
diimplementasikan. Ini bukan birokrasi — datanya ada di Google Sheets milik RT
sungguhan, dan salah bentuk data berarti pengurus harus memperbaiki manual.

Perbaikan bug kecil, salah tulis, dan perbaikan dokumen boleh langsung PR.

## Lingkungan

Lihat `README.md`. Ringkasnya: Node.js 20+, `npm install`, isi `.env` dari
`.env.example`, `npm run dev`.

**Jangan** memakai spreadsheet atau kredensial produksi siapa pun untuk
pengembangan. Buat spreadsheetmu sendiri, share ke service account-mu.

## Standar kode

- TypeScript ketat. `npm run lint` (Biome) harus bersih.
- Test: `npm test`. Perbaikan bug **wajib** disertai test yang gagal sebelum
  perbaikan dan lulus sesudahnya.
- Jangan menambah dependency baru untuk hal yang bisa diselesaikan beberapa
  baris dengan pustaka standar. Repo ini sengaja kecil.
- Perubahan yang menyentuh data: sertakan bukti dari eksekusi nyata
  (keluaran test, keluaran perintah), bukan "seharusnya berhasil".

## Aturan yang tidak bisa ditawar

Ini bukan preferensi gaya. Ini hal yang pernah menyebabkan kerusakan nyata:

1. **Jangan pernah menaruh kredensial di kode atau repo.** `.env`, kunci
   service account, `SPREADSHEET_ID` — tidak ada, dalam bentuk apa pun.
2. **Jangan mengubah bentuk skema sheet produksi tanpa izin.** Tab hidup
   memetakan kolom lewat nama header di baris pertama. Menambah kolom ke tab
   yang sudah berisi akan **gagal senyap**: nilai baru tersimpan sebagai string
   kosong, tanpa error. Fitur baru memakai tab baru.
3. **NIK dan data pribadi tidak boleh menyeberang utuh** dari server component
   ke klien. Props server component terserialkan ke payload RSC — terbaca di
   HTML. Samarkan **di server**, sebelum menjadi prop.
4. **Penyaringan RT/RW tidak boleh berasal dari klien.** Nilai dari query
   parameter atau body bisa dipalsukan. Ambil dari sesi.
5. **Kewenangan = peran DAN status akun.** Peran mentah tidak cukup. Akun
   `pending` bukan pengurus, sekalipun perannya `ketua`.
6. **`id_rt` selalu dari sesi, bukan body** — untuk semua penulisan.
7. **Jangan menulis ke sheet produksi saat menguji.** Fixture wajib bersuffix
   `@x.test`, dan harus diperiksa ulang sesudah dibersihkan — cleanup bisa
   gagal senyap. Percayai hasil pembacaan ulang, bukan exit code.

## Test

- **Jangan menyentuh spreadsheet produksi.** Mock lapisan `lib/sheets/repo`,
  atau pakai spreadsheet milikmu sendiri.
- Fixture uji yang menulis ke sheet: suffix `@x.test`, dan bersihkan tuntas.
- Uji yang mengubah status **tidak boleh** dijalankan dua kali dari seed yang
  sama — jalankan suite sekali per seed, atau state run sebelumnya membuat
  kegagalan palsu.

## Gaya PR

Satu unit logis per commit — jangan gabung "tambah fitur" dengan "rapikan
seluruh repo". Praktisnya: kalau satu commit tidak bisa dijelaskan dengan satu
kalimat, pecah.

Deskripsi PR: **apa masalahnya**, **apa yang diubah**, **bagaimana kamu
membuktikannya**, dan sertakan pernyataan CLA di atas.

## Melaporkan masalah keamanan

Jangan lewat issue publik. Lihat `SECURITY.md`.
