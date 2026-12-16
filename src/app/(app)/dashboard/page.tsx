import { signOutAction } from "@/app/(app)/actions";
import { DashboardTiles } from "@/components/dashboard/dashboard-tiles";
import { HomeHero } from "@/components/dashboard/home-hero";
import { NotifikasiPanel } from "@/components/dashboard/notifikasi-panel";
import { PeringatanSandiAwal } from "@/components/dashboard/peringatan-sandi-awal";
import { StatusAkunCard } from "@/components/registrasi/status-akun-card";
import { HomeMenuGrid } from "@/components/shell/home-menu-grid";
import { auth } from "@/lib/auth";
import { masihSandiAwal } from "@/lib/auth/password";
import {
	bolehApproveEfektif,
	bolehKelolaAkunEfektif,
	pengurusEfektif,
} from "@/lib/auth/roles";
import { rtConfig } from "@/lib/config";
import { getRawByEmail, getRawFresh } from "@/lib/sheets/users";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";
import { wilayahSesi } from "@/lib/tenant/wilayah-sesi";
import { maskNik } from "@/lib/utils";

export default async function DashboardPage() {
	const session = await auth();
	const status = session?.user.status ?? "pending";
	const role = session?.user.role ?? "warga";

	// Akun yang belum disetujui: dashboard-nya adalah kartu status + tombol
	// Cek status. Tidak ada hero, notifikasi, kisi menu, atau tiles — isinya
	// bisa membingungkan (menunya tampak bisa dipakai padahal belum).
	//
	// Ringkasan klaim dibaca di server supaya kartu status sudah ter-render di
	// HTML pertama (kartu itu satu-satunya isi dashboard akun menunggu). NIK
	// disamarkan SEBELUM jadi prop — nilai mentah ikut terserialkan ke payload
	// RSC, jadi jangan pernah dikirim utuh.
	if (status !== "aktif") {
		const u = await getRawByEmail(session?.user.email ?? "");
		return (
			<StatusAkunCard
				signOutAction={signOutAction}
				email={session?.user.email ?? ""}
				ringkasan={{
					status: u?.status ?? status,
					id_rt: u?.idRt ?? "",
					nama: u?.namaKlaim ?? "",
					no_kk: u?.noKkKlaim ?? "",
					// Disamarkan DI SINI, bukan di JSX: prop server component
					// terserialkan ke payload RSC (terbaca di HTML).
					nikMask: maskNik(u?.nikKlaim ?? ""),
					no_hp: u?.noHp ?? "",
					// "Sudah pernah mengisi" = id_rt + nama, BUKAN NIK. NIK kini
					// opsional; memakai NIK di sini menyembunyikan tombol
					// "Perbaiki data" dari orang yang justru perlu mengisinya.
					lengkap: !!(u?.idRt && u?.namaKlaim?.trim()),
				}}
			/>
		);
	}

	const pengurus = pengurusEfektif(role, status);
	const superadmin = role === "superadmin";
	const rw = role === "rw" && status === "aktif";
	const bisaApprove = bolehApproveEfektif(role, status);
	// Ringkasan data: pengurus RT **dan** pengawas RW. `pengurusEfektif` sengaja
	// tidak memuat `rw` (PRD §4 — ia bukan pengurus RT, dan menambahkannya ke
	// PENGURUS akan memberinya kewenangan tulis yang dilarang). Tapi `rw` berhak
	// MELIHAT (PRD §5), dan predikat yang benar untuk itu sudah ada dan dipakai
	// /warga, /keluarga, /kas-rw.
	//
	// Sebelumnya baris ini memakai `pengurus` saja, jadi akun `rw` aktif jatuh ke
	// teks "Ringkasan data hanya tersedia untuk pengurus." — dan di produksi itu
	// jadi React #441 (digest 3472734815), bukan sekadar teks: halaman gagal
	// total, Splash "Memuat…" tidak pernah hilang, dan form login tak ter-hydrate.
	const bolehRingkasan = bolehLihatDataWarga(role, status);
	const nama = session?.user.name ?? session?.user.email ?? "";

	// RT aktif tidak selalu ada di sesi: superadmin memilihnya di switcher, dan
	// pilihannya hidup di cookie. Membaca idRt sesi saja membuat hero selalu
	// memakai RT dari env build-time — "Superadmin · RT 02 / RW 03" walau
	// switcher sudah diset ke RT 01.
	const wilayah = await wilayahSesi(session?.user, rtConfig);

	// Peringatan sandi awal dibaca SEGAR, dan hanya kalau akunnya memang
	// punya sandi (akun Google-only tidak). Ditaruh di atas hero supaya
	// terlihat tanpa menggulir — peringatan keamanan yang perlu dicari
	// tidak akan dibaca.
	const baris = await getRawFresh(session?.user.email ?? "");
	const sandiMasihAwal =
		!!baris?.kata_sandi_hash && masihSandiAwal(baris.kata_sandi_hash);

	return (
		<div className="space-y-6">
			{sandiMasihAwal ? <PeringatanSandiAwal /> : null}
			<HomeHero name={nama} role={role} wilayah={wilayah} />
			<NotifikasiPanel
				email={session?.user.email}
				pengurus={pengurus}
				bisaApprove={bisaApprove}
				idRt={superadmin ? null : (session?.user.idRt ?? null)}
			/>
			<HomeMenuGrid
				pengurus={pengurus}
				superadmin={superadmin}
				bisaApprove={bisaApprove}
				rw={rw}
				// BUG yang diperbaiki 2026-10-21: `kelolaAkun` tidak pernah diteruskan,
				// jadi "Manajemen Akun" hilang dari kisi menu mobile padahal muncul di
				// sidebar desktop. HomeMenuGrid sudah menerima prop ini sejak awal
				// (default false) — pemanggilnya saja yang lupa mengisi.
				kelolaAkun={bolehKelolaAkunEfektif(role, status)}
			/>
			{bolehRingkasan ? (
				<DashboardTiles />
			) : (
				<p className="text-muted-foreground text-sm">
					Ringkasan data hanya tersedia untuk pengurus.
				</p>
			)}
			{/* Tombol donasi DIHAPUS dari badan dashboard — Udi 2026-10-20:
			    "kenapa ada button donasi saweria di halaman warga
			    http://localhost:3000/dashboard — hapus aja, harusnya di
			    footer aja". Tombolnya sudah ada di footer (SiteFooter), jadi di
			    sini dobel. */}
		</div>
	);
}
