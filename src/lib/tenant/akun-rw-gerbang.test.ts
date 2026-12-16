import { describe, expect, it } from "vitest";
import { pengurusEfektif } from "@/lib/auth/roles";
import { bolehLihatDataWarga } from "@/lib/tenant/rw";

// Keluhan nyata (Udi, akun `rw` warga.contoh@uji.local): "fitur RW nya rusak.
// masih ngga bisa login." Akunnya `role=rw` + `status=aktif`, dan /dashboard
// melempar React #441 (digest 3472734815) dengan pesan "Ringkasan data hanya
// tersedia untuk pengurus." — artinya gerbangnya memakai `pengurusEfektif`,
// yang TIDAK memuat `rw`.
//
// Repo ini sudah punya predikat yang BENAR untuk `rw` — `bolehLihatDataWarga`
// dari lib/tenant/rw.ts, dipakai /warga, /keluarga, dan /kas-rw — dengan
// komentar eksplisit "Pengurus RW ikut: ia mengawasi register warga lintas RT
// di wilayahnya (Udi 2026-09-23)".
//
// Test ini mengunci perbedaan keduanya, supaya halaman yang memakai predikat
// lama bisa ditemukan dan diperbaiki TANPA menebak, dan supaya tidak ada yang
// "memperbaiki" dengan menambahkan `rw` ke PENGURUS — itu memberi `rw`
// kewenangan TULIS (setujui pendaftar, ubah peran) yang dilarang PRD §4.

describe("akun rw: pengurusEfektif vs bolehLihatDataWarga", () => {
	it("PENGURUS sengaja TIDAK memuat rw (biar tak mewarisi kewenangan tulis)", () => {
		// Ini bukan bug — ini yang menjaga PRD §4. Kalau test ini merah,
		// seseorang menambahkan `rw` ke PENGURUS dan membuka pintu tulis.
		expect(pengurusEfektif("rw", "aktif")).toBe(false);
	});

	it("rw AKTIF boleh melihat data warga (predikat yang benar)", () => {
		expect(bolehLihatDataWarga("rw", "aktif")).toBe(true);
	});

	it("rw NON-aktif tetap ditolak (peran-efektif berlaku utuh)", () => {
		// PRD §3: status tetap digerbang. `rw` yang belum disetujui tak boleh
		// melihat apa pun.
		for (const s of ["pending", "ditolak", "nonaktif"] as const) {
			expect(bolehLihatDataWarga("rw", s)).toBe(false);
		}
	});

	it("gerbang PENGURUS lama menolak rw — inilah akar /dashboard melempar", () => {
		// Dibuktikan dari error produksi: /dashboard merender
		// "Ringkasan data hanya tersedia untuk pengurus." untuk akun rw aktif.
		const akun = { role: "rw" as const, status: "aktif" as const };
		const lolosGerbangLama = pengurusEfektif(akun.role, akun.status);
		const lolosGerbangBenar = bolehLihatDataWarga(akun.role, akun.status);
		expect(lolosGerbangLama).toBe(false);
		expect(lolosGerbangBenar).toBe(true);
	});

	it("peran pengurus RT tidak terpengaruh perubahan ini", () => {
		// Perbaikan untuk `rw` tidak boleh mengubah apa pun bagi ketua/
		// sekretaris/superadmin — itu yang dimaksud "jangan nyenggol fitur lain".
		for (const r of ["ketua", "sekretaris", "superadmin"] as const) {
			expect(bolehLihatDataWarga(r, "aktif")).toBe(true);
			expect(pengurusEfektif(r, "aktif")).toBe(true);
		}
		expect(bolehLihatDataWarga("warga", "aktif")).toBe(false);
	});
});
