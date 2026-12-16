
import Link from "next/link";
import { Peringatan } from "@/components/shared/state";

/**
 * Peringatan "kata sandimu masih 123456".
 *
 * Sengaja PERINGATAN, bukan paksaan (keputusan pemilik produk): warga yang
 * dipaksa mengganti sandi sebelum bisa memakai aplikasi akan menganggap
 * aplikasinya rusak, dan yang mendesak di sini bukan gerbang melainkan
 * pemberitahuan.
 *
 * Yang membuat peringatan ini berguna adalah ia muncul HANYA saat sandinya
 * benar-benar masih default (`masihSandiAwal()`), dan hilang sendiri begitu
 * diganti. Kalau ia selalu menyala, warga akan belajar mengabaikannya — dan
 * peringatan yang diabaikan sama saja tidak ada.
 *
 * Warnanya dari `<Peringatan>` bersama, bukan ditulis di sini: Udi 20 Sep
 * meminta keadaan seperti ini seragam di seluruh aplikasi, dan ada test yang
 * menjaga agar tidak ada blok amber tulis-tangan yang muncul lagi.
 *
 * CTA-nya `Link` + kelas tombol, BUKAN `<Button asChild>`. `<Button>` menarik
 * `Slot.Root` dari paket client `radix-ui` (lihat ui/button.tsx — berkas itu
 * tidak punya "use client"), dan komponen ini dirender dari Server Component
 * (`dashboard/page.tsx`) di dalam `<Peringatan>` yang bertanda "use client".
 * Di produksi rantai itu membuat RSC gagal menyerialkan `$Sreact.forward_ref`
 * → React #441 (digest 3472734815) → /dashboard mati total dan form login tak
 * ter-hydrate. `Link` cukup: tujuannya navigasi biasa ke /profil, tak perlu
 * perilaku tombol radix, dan tampilannya tetap tombol lewat kelas yang sama.
 *
 * IKONNYA TIDAK DIKIRIM (dulu `<Peringatan ikon={KeyRound}>`). `KeyRound` dari
 * lucide-react adalah KOMPONEN — yaitu fungsi. Berkas ini Server Component dan
 * `<Peringatan>` Client Component, jadi fungsinya menyeberang batas dan React
 * melempar hal yang sama: "Functions cannot be passed directly to Client
 * Components" → #441 (di produksi digest 3472734815) → /dashboard gagal total,
 * Splash "Memuat…" tak pernah hilang. Ini kena SEMUA peran, tapi paling
 * kentara pada `rw`: ia yang pertama membuka /dashboard dengan sandi awal.
 *
 * `Peringatan` sudah punya ikon bawaan (AlertTriangle) yang justru lebih tepat
 * untuk pesan ini, jadi prop `ikon` cukup dihilangkan — tidak ada fungsi yang
 * menyeberang.
 *
 * Kelas tombolnya disalin (bukan diimpor dari ui/button.tsx) justru supaya
 * berkas ini tidak lagi menarik paket client apa pun.
 */
export function PeringatanSandiAwal() {
	return (
		<Peringatan>
			<p className="font-medium">Kata sandimu masih 123456</p>
			<p className="mt-0.5">
				Kata sandi itu sama untuk semua akun baru, jadi siapa pun yang tahu
				emailmu bisa masuk. Ganti sekarang — hanya butuh sebentar.
			</p>
			<Link
				href="/profil"
				className="mt-2.5 inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-primary px-3 font-medium text-primary-foreground text-sm outline-none transition-all hover:bg-primary/90 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
			>
				Ganti Kata Sandi
			</Link>
		</Peringatan>
	);
}
