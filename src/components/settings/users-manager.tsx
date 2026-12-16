"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Daftar, Role, Status } from "@/components/settings/akun-tipe";
import { type RtPilihan, RtTeks } from "@/components/settings/rt-teks";
import { TambahAkunDialog } from "@/components/settings/tambah-akun-dialog";
import { TableSkeleton } from "@/components/shared/loading-skeletons";
import { Galat, Kosong } from "@/components/shared/state";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";

export type { Daftar, Role, Status } from "@/components/settings/akun-tipe";

type User = {
	email: string;
	nama: string;
	role: Role;
	status: Status;
	idKeluargaTerkait: string | null;
	idRt: string | null;
	dibuatPada: string;
};

/**
 * Semua peran — superadmin boleh menetapkan apa saja.
 *
 * `rw` hanya bisa diangkat pengelola aplikasi: pengurus RW mengurus wilayah
 * lintas-RT, dan tak ada Ketua RT yang berwenang atas RT tetangga.
 */
const ROLES: Role[] = ["warga", "sekretaris", "ketua", "rw", "superadmin"];
/** Peran yang bisa DIPEROLEH dari pengurus RT (Ketua mengangkat Sekretaris). */
const PERAN_PENGURUS: Role[] = ["warga", "sekretaris"];

/** Nama peran untuk dibaca manusia — `rw` mentah terbaca seperti singkatan. */
const ROLE_LABEL: Record<Role, string> = {
	warga: "Warga",
	sekretaris: "Sekretaris",
	ketua: "Ketua RT",
	rw: "Pengurus RW",
	superadmin: "Super Admin",
};

const STATUS_TONE: Record<Status, string> = {
	pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
	aktif:
		"bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
	nonaktif: "bg-slate-100 text-slate-800 dark:bg-slate-950 dark:text-slate-300",
	ditolak: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};
const STATUS_LABEL: Record<Status, string> = {
	pending: "Menunggu",
	aktif: "Aktif",
	nonaktif: "Dinonaktifkan",
	ditolak: "Ditolak",
};

async function fetchUsers(): Promise<Daftar> {
	const res = await fetch("/api/v1/users");
	if (!res.ok) throw new Error("Gagal memuat akun");
	return (await res.json()).data as Daftar;
}

/**
 * Daftar akun. `lihatSaja` (rw) dan `superadmin=false` (Ketua/Sekretaris RT)
 * sama-sama MELIHAT: pemilih peran/RT, tombol Hapus/Nonaktifkan/Aktifkan, dan
 * kolom Aksi semuanya disembunyikan. Yang menyembunyikan adalah server
 * (`users/route.ts` menolak field itu), UI hanya tidak menawarkan hal yang
 * pasti gagal.
 *
 * Beda `rw` dari pengurus RT: cakupannya lintas-RT (satu wilayah RW) dan
 * kewenangan mutasinya NOL — bukan "hanya warga RT-nya".
 */
export function UsersManager({
	superadmin = false,
	role,
	lihatSaja = false,
	idRtAktor = null,
}: {
	superadmin?: boolean;
	/** Peran aktor — menentukan siapa boleh mengubah PERAN (Ketua saja). */
	role: Role;
	/** Pengurus RW: lihat saja, tanpa satu pun kontrol mutasi (§5.5). */
	lihatSaja?: boolean;
	/**
	 * id_rt AKTOR (bukan target). Terisi = pengurus satu RT, dan itu mengunci
	 * RT pada dialog Tambah Akun: server menolak akun di luar RT-nya, jadi
	 * pemilih RT yang bebas cuma menawarkan pilihan yang pasti gagal.
	 */
	idRtAktor?: string | null;
}) {
	const qc = useQueryClient();
	const { data, isLoading, error, refetch } = useQuery({
		queryKey: ["users"],
		queryFn: fetchUsers,
	});
	const [pendingRow, setPendingRow] = useState<string | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

	/**
	 * Peran yang bisa dipilih saat MEMBUAT akun. Pengurus RT tidak boleh
	 * membuat superadmin (server juga menolaknya) — menawarkannya di sini
	 * hanya menghasilkan 403 setelah form diisi penuh.
	 */
	const peranTambahAkun: Role[] = idRtAktor
		? ROLES.filter((r) => r !== "superadmin")
		: ROLES;

	const mut = useMutation({
		mutationFn: async (body: {
			email: string;
			role?: Role;
			status?: Status;
			idRt?: string;
		}) => {
			const res = await fetch("/api/v1/users", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			const json = await res.json();
			if (!res.ok) throw new Error(json?.error?.message ?? "Gagal menyimpan");
			return json.data as Daftar;
		},
		onMutate: (b) => setPendingRow(b.email),
		onSettled: () => setPendingRow(null),
		onSuccess: (data) => {
			// Server balas daftar SEGAR — pakai langsung. Refetch bisa mendarat
			// di instance serverless lain yang cache-nya belum dibatalkan.
			qc.setQueryData<Daftar>(["users"], data);
			toast.success("Akun diperbarui.");
		},
		onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal."),
	});

	const delMut = useMutation({
		mutationFn: async (email: string) => {
			const res = await fetch("/api/v1/users", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email }),
			});
			const json = await res.json();
			if (!res.ok) throw new Error(json?.error?.message ?? "Gagal menghapus");
			return json.data as Daftar;
		},
		onMutate: (email) => setPendingRow(email),
		onSettled: () => setPendingRow(null),
		onSuccess: (data) => {
			// Daftar segar dari server: baris yang baru dihapus langsung hilang.
			qc.setQueryData<Daftar>(["users"], data);
			toast.success("Akun dihapus.");
		},
		onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal."),
	});

	if (error)
		return (
			<Galat judul="Gagal memuat daftar akun." onCobaLagi={() => refetch()} />
		);
	if (isLoading) return <TableSkeleton rows={6} cols={4} />;

	const users = data?.users ?? [];
	const daftarRt = data?.rt ?? [];
	const pending = users.filter((u) => u.status === "pending");
	const rest = users.filter((u) => u.status !== "pending");

	/**
	 * Izin per BARIS, bukan per halaman: satu tabel memuat pengurus dan warga
	 * sekaligus, dan pengurus RT hanya boleh menyentuh warganya. Server tetap
	 * pemutus akhir — ini cuma supaya tombol yang pasti gagal tak ditawarkan.
	 */
	function izin(u: User) {
		if (superadmin) {
			return { peran: true, status: true, hapus: true, peranPilihan: null };
		}
		// Pengurus RW: menonton, bukan menyentuh. Semua aksi ditutup di sini DAN
		// di server; menghilangkan tombol saja tak menolong karena UI bisa
		// dilewati (§5.2).
		if (lihatSaja) {
			return { peran: false, status: false, hapus: false, peranPilihan: null };
		}
		// Akun pengurus: superadmin saja. Termasuk diri sendiri — Ketua yang
		// membekukan/menghapus akunnya sendiri meninggalkan RT tanpa pengurus.
		const targetWarga = u.role === "warga";
		if (!targetWarga) {
			return { peran: false, status: false, hapus: false, peranPilihan: null };
		}
		return {
			peran: role === "ketua",
			status: true,
			hapus: true,
			peranPilihan: PERAN_PENGURUS,
		};
	}

	/** Kolom peran + tombol aksi. Sama untuk baris tabel dan kartu HP. */
	function Aksi({ u }: { u: User }) {
		const bisa = izin(u);
		if (!bisa.status && !bisa.hapus) return null;
		const busy = pendingRow === u.email;
		if (busy) return <Loader2 className="size-4 animate-spin" />;
		return (
			<div className="flex items-center gap-1">
				{bisa.status && u.status === "pending" && (
					<>
						<Button
							size="sm"
							onClick={() => mut.mutate({ email: u.email, status: "aktif" })}
						>
							<Check className="size-4" /> Setujui
						</Button>
						<Button
							size="sm"
							variant="outline"
							onClick={() => mut.mutate({ email: u.email, status: "ditolak" })}
						>
							<X className="size-4" /> Tolak
						</Button>
					</>
				)}
				{bisa.status && u.status === "aktif" && (
					<Button
						size="sm"
						variant="ghost"
						onClick={() => mut.mutate({ email: u.email, status: "nonaktif" })}
					>
						Nonaktifkan
					</Button>
				)}
				{bisa.status && (u.status === "nonaktif" || u.status === "ditolak") && (
					<Button
						size="sm"
						variant="ghost"
						onClick={() => mut.mutate({ email: u.email, status: "aktif" })}
					>
						Aktifkan
					</Button>
				)}
				{bisa.hapus && (
					<Button
						size="sm"
						variant="ghost"
						className="text-destructive hover:text-destructive"
						onClick={() => setDeleteTarget(u)}
					>
						<Trash2 className="size-4" />
					</Button>
				)}
			</div>
		);
	}

	function PeranSelect({ u }: { u: User }) {
		const bisa = izin(u);
		if (!bisa.peran) return null;
		const pilihan = bisa.peranPilihan ?? ROLES;
		return (
			<Select
				value={u.role}
				disabled={pendingRow === u.email}
				onValueChange={(role) =>
					mut.mutate({ email: u.email, role: role as Role })
				}
			>
				<SelectTrigger className="h-8 w-36">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{pilihan.map((r) => (
						<SelectItem key={r} value={r} className="capitalize">
							{ROLE_LABEL[r] ?? r}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		);
	}

	/**
	 * Kartu akun untuk HP. Tabel empat kolom di 390px memotong dropdown peran
	 * sampai tak bisa dipakai, jadi di bawah md tabelnya diganti kartu.
	 */
	function Kartu({ u }: { u: User }) {
		return (
			<li className="space-y-3 rounded-xl border p-3.5">
				<div className="flex items-start justify-between gap-2">
					<div className="min-w-0">
						<p className="truncate font-medium text-sm">{u.nama || "—"}</p>
						<p className="truncate text-muted-foreground text-xs">{u.email}</p>
					</div>
					<Badge className={STATUS_TONE[u.status]} variant="secondary">
						{STATUS_LABEL[u.status]}
					</Badge>
				</div>
				<PeranSelect u={u} />
				<div className="flex items-center gap-2">
					<span className="text-muted-foreground text-xs">RT</span>
					<RtTeks idRt={u.idRt} daftarRt={daftarRt} />
				</div>
				{/*
				 * Syaratnya dulu `superadmin && !lihatSaja`, jadi di HP tombol
				 * Hapus/Aktifkan HANYA muncul untuk superadmin — Ketua & Sekretaris
				 * melihat kartu tanpa tombol apa pun, padahal di tabel desktop
				 * (lihat `Row`) tombolnya ada. BUG: perilaku beda antara HP dan
				 * desktop untuk peran yang sama.
				 *
				 * Sekarang cukup `!lihatSaja`, sama dengan `Row`. Izin per baris
				 * tetap diputuskan `izin()` di dalam `Aksi` — ia mengembalikan
				 * `null` kalau tak ada yang boleh dilakukan, jadi baris akun
				 * pengurus tetap bersih tanpa tombol.
				 */}
				{lihatSaja ? null : (
					<div className="flex flex-wrap items-center gap-2">
						<Aksi u={u} />
					</div>
				)}
			</li>
		);
	}

	function Row({ u }: { u: User }) {
		const busy = pendingRow === u.email;
		return (
			<TableRow>
				<TableCell>
					<div className="font-medium">{u.nama || "—"}</div>
					<div className="text-muted-foreground text-xs">{u.email}</div>
				</TableCell>
				<TableCell>
					<Badge className={STATUS_TONE[u.status]} variant="secondary">
						{STATUS_LABEL[u.status]}
					</Badge>
				</TableCell>
				<TableCell>
					<PeranSelect u={u} />
				</TableCell>
				<TableCell>
					<RtTeks idRt={u.idRt} daftarRt={daftarRt} />
				</TableCell>
				{lihatSaja ? null : (
					<TableCell className="text-right">
						<div
							className={
								busy
									? "flex justify-end"
									: "flex justify-end gap-1 whitespace-nowrap"
							}
						>
							<Aksi u={u} />
						</div>
					</TableCell>
				)}
			</TableRow>
		);
	}

	/** Satu bagian: kartu di HP, tabel dari md ke atas. */
	function Daftar({ items }: { items: User[] }) {
		return (
			<>
				<ul className="space-y-2 md:hidden">
					{items.map((u) => (
						<Kartu key={u.email} u={u} />
					))}
				</ul>
				<Table className="hidden md:table">
					<TableHeader>
						<TableRow>
							<TableHead>Akun</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Peran</TableHead>
							<TableHead>RT</TableHead>
							{lihatSaja ? null : (
								<TableHead className="text-right">Aksi</TableHead>
							)}
						</TableRow>
					</TableHeader>
					<TableBody>
						{items.map((u) => (
							<Row key={u.email} u={u} />
						))}
					</TableBody>
				</Table>
			</>
		);
	}

	return (
		<div className="space-y-8">
			{/* Tambah akun: pengelola aplikasi saja. Pengurus RT tidak punya
			    tombolnya karena server juga menolak (lihat POST di
			    api/v1/users/route.ts) — Ketua yang bisa membuat akun bisa
			    membuat akun di RT lain dan mengangkat dirinya superadmin. */}
			{superadmin ? (
				<div className="flex justify-end">
					<TambahAkunDialog
						peranTersedia={peranTambahAkun}
						daftarRt={daftarRt}
						rtTerkunci={idRtAktor ?? undefined}
					/>
				</div>
			) : null}

			<section className="space-y-3">
				<div className="flex items-center gap-2">
					<h2 className="font-medium">Menunggu Persetujuan</h2>
					{pending.length > 0 ? (
						<Badge variant="secondary">{pending.length}</Badge>
					) : null}
				</div>
				{pending.length === 0 ? (
					<Kosong ikon="akun" judul="Tidak ada pendaftaran baru." />
				) : (
					<Daftar items={pending} />
				)}
			</section>

			<section className="space-y-3">
				<h2 className="font-medium">Semua Akun ({rest.length})</h2>
				<Daftar items={rest} />
			</section>

			<AlertDialog
				open={deleteTarget !== null}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Hapus akun ini?</AlertDialogTitle>
						<AlertDialogDescription>
							Akun{" "}
							<span className="font-medium text-foreground">
								{deleteTarget?.email}
							</span>{" "}
							akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Batal</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={() => {
								if (deleteTarget) delMut.mutate(deleteTarget.email);
								setDeleteTarget(null);
							}}
						>
							<Trash2 className="size-4" /> Hapus
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
