"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Daftar, Role } from "@/components/settings/akun-tipe";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";

/**
 * Dialog "Tambah Akun" untuk pengelola aplikasi.
 *
 * TIDAK ada kolom kata sandi, dan itu disengaja: sandi awal seragam dari server
 * (`SANDI_AWAL`), lalu pemilik akun menggantinya sendiri lewat /profil. Kalau
 * pengurus boleh mengetikkan sandi, ia tahu sandi orang lain — dan itu tidak
 * bisa diaudit.
 *
 * `peranTersedia` dan `rtTersedia` yang menentukan bentuk formnya:
 *
 * - Pengelola aplikasi (superadmin TANPA id_rt): semua peran, boleh pilih RT.
 * - Pengurus RT (superadmin ber-id_rt): tanpa `superadmin` (server juga
 *   menolaknya), dan RT terkunci ke RT-nya sendiri.
 *
 * Kolom RT ditampilkan HANYA untuk peran yang memang terikat satu RT. Dua peran
 * TIDAK punya RT sendiri dan karena itu tidak boleh ditawari pilihan RT:
 *
 * - `rw` — wilayahnya SELURUH RW (semua RT anggotanya), bukan satu RT. Sama
 *   seperti superadmin lintas-RT. Memintanya memilih satu RT memaksanya
 *   berbohong, dan pilihannya tak akan pernah dipakai (lihat `gate.ts` &
 *   PRD Role RW §4: "Tidak punya id_rt ... wilayahnya rw").
 * - `superadmin` — mengelola aplikasi lintas RT, tak punya RT tunggal.
 *
 * Kalau RT tetap dikirim untuk peran itu, hasilnya dua-duanya salah: akun
 * terikat RT sembarang (RW jadi tampak pengurus RT), atau akun tanpa RT karena
 * pengguna mengosongkan pilihannya.
 */
/** Peran yang TIDAK terikat satu RT → tidak boleh ditawari pilihan RT. */
const PERAN_TANPA_RT: Role[] = ["rw", "superadmin"];

export function TambahAkunDialog({
	peranTersedia,
	daftarRt,
	rtTerkunci,
}: {
	peranTersedia: Role[];
	daftarRt: { id_rt: string; nama_rt: string; rw?: string }[];
	/** Terisi = RT terkunci (pengurus satu RT), dan pemilihnya disembunyikan. */
	rtTerkunci?: string;
}) {
	const qc = useQueryClient();
	const [buka, setBuka] = useState(false);
	const [nama, setNama] = useState("");
	const [email, setEmail] = useState("");
	const [username, setUsername] = useState("");
	const [role, setRole] = useState<Role>(peranTersedia[0] ?? "warga");
	const [idRt, setIdRt] = useState(rtTerkunci ?? daftarRt[0]?.id_rt ?? "");

	// Peran yang tak punya RT sendiri (`rw`, `superadmin`) TIDAK boleh mengirim
	// idRt — kalau dikirim, akun RW terikat satu RT dan berhenti jadi pengawas
	// RW (lihat komentar kepala berkas).
	const perluRt = !PERAN_TANPA_RT.includes(role) && !rtTerkunci;

	const mut = useMutation({
		mutationFn: async () => {
			const res = await fetch("/api/v1/users", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					nama,
					email,
					username,
					role,
					// RT hanya dikirim kalau perannya memang terikat RT.
					...(perluRt && idRt ? { idRt } : {}),
				}),
			});
			const json = await res.json().catch(() => null);
			if (!res.ok) {
				const issues = json?.error?.issues;
				throw new Error(
					issues?.[0]?.message ??
						json?.error?.message ??
						"Gagal menambah akun.",
				);
			}
			return json.data as Daftar;
		},
		onSuccess: (data) => {
			// Server balas daftar SEGAR — pakai langsung, jangan refetch: di Vercel
			// refetch bisa mendarat di instance lain yang cache-nya belum dibatalkan.
			qc.setQueryData<Daftar>(["users"], data);
			toast.success(`Akun ${email} dibuat. Kata sandi awal: 123456`);
			setBuka(false);
			setNama("");
			setEmail("");
			setUsername("");
		},
		onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal."),
	});

	return (
		<Dialog open={buka} onOpenChange={setBuka}>
			<DialogTrigger asChild>
				<Button size="sm" className="gap-1.5">
					<UserPlus className="size-4" /> Tambah Akun
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Tambah Akun</DialogTitle>
					<DialogDescription>
						Akun langsung aktif dengan kata sandi awal <b>123456</b>. Sampaikan
						ke pemiliknya agar segera mengganti lewat halaman Profil.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					<div className="space-y-1.5">
						<label htmlFor="akun-nama" className="font-medium text-sm">
							Nama lengkap
						</label>
						<Input
							id="akun-nama"
							value={nama}
							onChange={(e) => setNama(e.target.value)}
							placeholder="mis. Budi Santoso"
						/>
					</div>
					<div className="space-y-1.5">
						<label htmlFor="akun-email" className="font-medium text-sm">
							Email
						</label>
						<Input
							id="akun-email"
							type="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							placeholder="mis. budi@contoh.id"
						/>
					</div>
					<div className="space-y-1.5">
						<label htmlFor="akun-username" className="font-medium text-sm">
							Username
						</label>
						<Input
							id="akun-username"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							placeholder="3–30 huruf/angka/titik/garis bawah"
						/>
						<p className="text-muted-foreground text-xs">
							Dipakai untuk masuk, bisa juga pakai email.
						</p>
					</div>
					<div className="space-y-1.5">
						<span className="font-medium text-sm">Peran</span>
						<Select value={role} onValueChange={(v) => setRole(v as Role)}>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{peranTersedia.map((r) => (
									<SelectItem key={r} value={r} className="capitalize">
										{r}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{perluRt ? (
						<div className="space-y-1.5">
							<span className="font-medium text-sm">RT</span>
							<Select value={idRt} onValueChange={setIdRt}>
								<SelectTrigger>
									<SelectValue placeholder="Pilih RT" />
								</SelectTrigger>
								<SelectContent>
									{daftarRt.map((t) => (
										<SelectItem key={t.id_rt} value={t.id_rt}>
											{t.nama_rt}
											{t.rw ? ` (RW ${t.rw})` : ""}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<p className="text-muted-foreground text-xs">
								Akun tanpa RT tidak bisa membuka data apa pun.
							</p>
						</div>
					) : rtTerkunci ? (
						<p className="text-muted-foreground text-xs">
							Akun ini akan terhubung ke RT-mu.
						</p>
					) : (
						<p className="text-muted-foreground text-xs">
							{role === "rw"
								? "Pengurus RW tidak terikat satu RT — wilayahnya seluruh RW, jadi akun ini tidak diberi RT."
								: "Akun ini tidak terikat RT."}
						</p>
					)}
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => setBuka(false)}>
						Batal
					</Button>
					<Button
						onClick={() => mut.mutate()}
						disabled={
							mut.isPending || !nama.trim() || !email.trim() || !username.trim()
						}
					>
						{mut.isPending ? "Menyimpan…" : "Buat Akun"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
