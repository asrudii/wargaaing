import { Mail, ShieldCheck, UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { AccountStatus, Role } from "@/lib/auth";
import { labelWilayah, type WilayahAktif } from "@/lib/tenant/wilayah";

function initials(name: string): string {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase())
			.join("") || "?"
	);
}

const ROLE_LABEL: Record<Role, string> = {
	warga: "Warga",
	sekretaris: "Sekretaris",
	ketua: "Ketua RT",
	rw: "Pengurus RW",
	superadmin: "Super Admin",
};

const STATUS: Record<AccountStatus, { label: string; cls: string }> = {
	aktif: {
		label: "Aktif",
		cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
	},
	pending: {
		label: "Menunggu persetujuan",
		cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
	},
	nonaktif: {
		label: "Dinonaktifkan",
		cls: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
	},
	ditolak: {
		label: "Ditolak",
		cls: "bg-red-500/10 text-red-600 dark:text-red-400",
	},
};

type Props = {
	name: string;
	email: string;
	role: Role;
	status: AccountStatus;
	idKeluargaTerkait?: string | null;
	/** Wilayah RT aktif — dari registry, bukan env build-time. */
	wilayah: WilayahAktif;
};

/**
 * Kartu identitas akun (read-only). Data dari sesi auth (sheet `users`).
 *
 * Tombol "Keluar" DIPINDAH ke luar kartu ini (Udi 2026-09-28: "tombol keluar
 * harusnya di paling bawah, berwarna merah"). Dulu ia menempel di ekor kartu,
 * sehingga muncul MENYELIP di tengah halaman — tepat di atas form Ganti Kata
 * Sandi. Akibatnya tombol paling berbahaya (mengakhiri sesi) justru duduk di
 * jalur baca, sebelum aksi yang lebih sering dipakai. Sekarang urutannya:
 * identitas → ganti sandi → keluar, dan tombol keluar jadi penutup halaman.
 */
export function ProfilCard({
	name,
	email,
	role,
	status,
	idKeluargaTerkait,
	wilayah,
}: Props) {
	const st = STATUS[status];
	const alamat = [wilayah.kelurahan, wilayah.kecamatan, wilayah.kota]
		.filter(Boolean)
		.join(", ");

	const rows: {
		icon: React.ElementType;
		label: string;
		value: React.ReactNode;
	}[] = [
		{ icon: Mail, label: "Email", value: email },
		{ icon: ShieldCheck, label: "Peran", value: ROLE_LABEL[role] },
		{
			icon: UserRound,
			label: "Wilayah",
			value: `${labelWilayah(wilayah)}${alamat ? ` · ${alamat}` : ""}`,
		},
	];
	if (idKeluargaTerkait) {
		rows.push({
			icon: UserRound,
			label: "KK terkait",
			value: idKeluargaTerkait,
		});
	}

	return (
		<div className="space-y-6">
			{/* Header card */}
			<Card className="gap-0 overflow-hidden py-0">
				<div className="bg-gradient-to-br from-primary/15 via-card to-card p-6 md:p-7">
					<div className="flex items-center gap-4">
						<div className="grid size-16 shrink-0 place-items-center rounded-full bg-primary font-semibold text-2xl text-primary-foreground md:size-20 md:text-3xl">
							{initials(name)}
						</div>
						<div className="min-w-0">
							<h1 className="font-semibold text-xl md:text-2xl">{name}</h1>
							<span
								className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 font-medium text-xs ${st.cls}`}
							>
								{st.label}
							</span>
						</div>
					</div>
				</div>
			</Card>

			{/* Detail rows — padding vertikal dari tiap baris (`py-3.5`), jadi
			    Card sengaja `py-0` supaya tidak dobel. Yang perlu dijaga: baris
			    pertama/terakhir tidak menempel ke tepi kartu. Karena tiap baris
			    sudah punya padding sendiri, `py-0` di sini benar — bukan sumber
			    masalah padding. */}
			<Card className="gap-0 py-0">
				<CardContent className="divide-y p-0">
					{rows.map((r) => (
						<div
							key={r.label}
							className="flex items-start gap-3 px-4 py-3.5 md:px-5 md:py-4"
						>
							<span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
								<r.icon className="size-[18px]" />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-muted-foreground text-xs">{r.label}</p>
								{/* `break-words`, bukan `truncate`: email dan nama wilayah
								    panjang harus terbaca utuh, bukan dipotong "…". */}
								<p className="break-words text-sm">{r.value}</p>
							</div>
						</div>
					))}
				</CardContent>
			</Card>
		</div>
	);
}
