# Anti-Spam Form Publik `/daftar-kk`

Proteksi endpoint pendaftaran KK publik (`POST /api/v1/publik/keluarga`) — endpoint
tanpa autentikasi, jadi rawan flood/bot. Tiga lapis, tanpa dependency eksternal.

## Kenapa perlu

Form `/daftar-kk` sengaja terbuka: warga bisa isi data KK tanpa akun (PRD §7.3).
Konsekuensinya endpoint bisa di-spam bot atau diflood. Tiga lapis di bawah menahan
abuse skala RT tanpa memberatkan warga asli maupun menambah biaya infra.

## Lapisan

### 1. Rate limit per-IP
- **Batas:** 5 submit / 10 menit per IP.
- **Respons saat kena:** `429` + header `Retry-After` (detik).
- **Implementasi:** `src/lib/rate-limit.ts` — sliding window in-memory (`Map<ip, timestamp[]>`),
  tanpa Redis/KV. IP diambil dari `x-forwarded-for` (di-set Vercel), fallback `x-real-ip` → `"unknown"`.
- **Cleanup:** map dibersihkan opportunistik saat >5000 entri agar tak tumbuh tanpa batas.

### 2. Honeypot (`_hp`)
- Field input tersembunyi dari manusia (`absolute left-[-9999px]`, `aria-hidden`, `tabIndex=-1`,
  `autoComplete="off"`) tapi biasanya diisi bot autofill.
- Kalau `_hp` terisi → server **drop diam-diam** dan balikin **fake `201`** (bukan error),
  supaya bot mengira sukses dan tidak ganti strategi.
- Field dirender di `KeluargaForm` hanya saat `publicMode`.

### 3. Min-dwell (`_t`)
- `_t` = epoch-ms saat form dibuka (di-set client `useState(() => Date.now())`).
- Submit **< 3 detik** sejak form dibuka dianggap bot (manusia tak mungkin secepat itu
  mengisi KK lengkap) → drop diam-diam, fake `201`.

## Cakupan

- Semua lapisan **hanya aktif di mode publik** (`publicMode`). Form pengurus internal
  (`POST /api/v1/keluarga`) tidak terpengaruh — payload `_hp`/`_t` cuma dikirim saat publik.
- Urutan cek server: rate limit → honeypot → min-dwell → validasi Zod → `createKeluarga`.

## File terkait

| File | Peran |
|------|-------|
| `src/lib/rate-limit.ts` | Sliding-window limiter + `clientIp()` |
| `src/lib/rate-limit.test.ts` | 5 unit test (limit, window reset, isolasi key, parse IP) |
| `src/app/api/v1/publik/keluarga/route.ts` | Endpoint publik, 3 lapis + fake 201 |
| `src/components/forms/keluarga-form.tsx` | Honeypot input + kirim `_hp`/`_t` saat `publicMode` |

## Batasan & jalur upgrade

Rate limiter **in-memory per-instance**: state reset saat cold start dan **tidak
di-share** antar region/instance Vercel. Cukup untuk menahan burst spam kasual (skala RT).

Kalau muncul abuse volumetrik atau terdistribusi, upgrade ke store bersama:
- **Vercel KV / Upstash Redis** dengan sliding-window key `daftar-kk:<ip>`.
- Atau **Vercel WAF** rate-limit rule di edge (sebelum function terpanggil, hemat invocation).

Ditandai `ponytail:` di `src/lib/rate-limit.ts`.

## Cara verifikasi manual

```bash
# Kirim 6x cepat — yang ke-6 harus 429
for i in $(seq 1 6); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST \
    {BASE_URL}/api/v1/publik/keluarga \
    -H 'Content-Type: application/json' -d '{}'
done
# Honeypot: kirim _hp terisi → 201 tapi TIDAK tersimpan (cek sheet keluarga kosong)
```
