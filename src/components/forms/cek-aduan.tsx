"use client";

import { CheckCircle2, Clock, Loader2, Search, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
	PilihRt,
	rtEfektif,
	useDaftarRt,
	withRt,
} from "@/components/forms/pilih-rt";
import { GalatForm, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Found = {
	found: true;
	nomor_tiket: string;
	kategori: string;
	lokasi: string;
	status_aduan: string;
	catatan_pengurus: string;
	dibuat_pada: string;
	diperbarui_pada: string;
};
type Result = { found: false } | Found;

const STATUS_UI: Record<
	string,
	{ icon: typeof Clock; tone: string; label: string; desc: string }
> = {
	BARU: {
		icon: Clock,
		tone: "text-amber-600",
		label: "Aduan Diterima",
		desc: "Aduan kamu sudah masuk dan menunggu ditinjau pengurus RT.",
	},
	DIPROSES: {
		icon: Loader2,
		tone: "text-sky-600",
		label: "Sedang Diproses",
		desc: "Pengurus sedang menindaklanjuti aduan kamu.",
	},
	SELESAI: {
		icon: CheckCircle2,
		tone: "text-emerald-600",
		label: "Selesai",
		desc: "Aduan kamu sudah ditangani. Lihat catatan pengurus di bawah.",
	},
	DITOLAK: {
		icon: XCircle,
		tone: "text-red-600",
		label: "Tidak Dilanjutkan",
		desc: "Aduan ini tidak dilanjutkan. Alasannya ada di catatan pengurus.",
	},
};

function tanggal(iso: string): string {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "—";
	return d.toLocaleDateString("id-ID", {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

export function CekAduan({ initialTiket = "" }: { initialTiket?: string }) {
	const [tiket, setTiket] = useState(initialTiket);
	const [result, setResult] = useState<Result | null>(null);
	const [loading, setLoading] = useState(false);
	const [err, setErr] = useState("");
	const daftarRt = useDaftarRt();
	const [rtDipilih, setRtDipilih] = useState("");
	const rt = rtEfektif(daftarRt, rtDipilih);

	async function check() {
		setErr("");
		setResult(null);
		if (tiket.trim().length < 6) {
			setErr("Masukkan nomor tiket lengkap (contoh: ADU-260830-K7M2).");
			return;
		}
		if ((daftarRt?.length ?? 0) > 1 && !rt) {
			setErr("Pilih RT kamu dulu.");
			return;
		}
		setLoading(true);
		try {
			const res = await fetch(withRt("/api/v1/publik/cek-pengaduan", rt), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ nomor_tiket: tiket.trim() }),
			});
			const body = await res.json();
			if (!res.ok) {
				setErr(body?.error?.message ?? "Gagal memeriksa. Coba lagi.");
				return;
			}
			setResult(body.data as Result);
		} catch {
			setErr("Tidak ada koneksi. Coba lagi.");
		} finally {
			setLoading(false);
		}
	}

	return (
		// Isinya satu nomor tiket pendek — lihat catatan di cek-kk.
		<div className="max-w-xl space-y-4">
			<PilihRt daftar={daftarRt} value={rtDipilih} onChange={setRtDipilih} />
			<div className="flex gap-2">
				<Input
					value={tiket}
					onChange={(e) => {
						setTiket(e.target.value.toUpperCase());
						setErr("");
					}}
					onKeyDown={(e) => e.key === "Enter" && check()}
					placeholder="ADU-260830-K7M2"
					autoComplete="off"
					className="h-11 font-mono"
					aria-invalid={Boolean(err) || undefined}
					aria-label="Nomor tiket aduan"
				/>
				<Button
					onClick={check}
					disabled={loading || tiket.trim().length < 6}
					className="h-11"
				>
					<Search className="size-4" /> {loading ? "Cek…" : "Cek"}
				</Button>
			</div>

			<GalatForm pesan={err} />

			{result && !result.found ? (
				<Kosong
					ikon="cekGagal"
					judul="Nomor tiket tidak ditemukan."
					petunjuk={
						<>
							Periksa lagi ketikannya, atau{" "}
							<Link
								href="/pengaduan"
								className="text-primary underline underline-offset-4"
							>
								kirim aduan baru
							</Link>
							.
						</>
					}
				/>
			) : null}

			{result?.found ? <StatusView r={result} /> : null}
		</div>
	);
}

function StatusView({ r }: { r: Found }) {
	const ui = STATUS_UI[r.status_aduan] ?? {
		icon: Clock,
		tone: "text-muted-foreground",
		label: r.status_aduan,
		desc: "",
	};
	const Icon = ui.icon;
	return (
		<div className="rounded-lg border p-5">
			<div className="text-center">
				<Icon className={`mx-auto size-10 ${ui.tone}`} />
				<p className="mt-3 font-semibold text-lg">{ui.label}</p>
				<p className="font-mono text-muted-foreground text-xs">
					{r.nomor_tiket}
				</p>
				{ui.desc ? <p className="mt-2 text-sm">{ui.desc}</p> : null}
			</div>

			<dl className="mt-4 space-y-2 border-t pt-4 text-sm">
				<Baris k="Kategori" v={r.kategori} />
				<Baris k="Lokasi" v={r.lokasi} />
				<Baris k="Dikirim" v={tanggal(r.dibuat_pada)} />
				{r.diperbarui_pada ? (
					<Baris k="Diperbarui" v={tanggal(r.diperbarui_pada)} />
				) : null}
			</dl>

			{r.catatan_pengurus ? (
				<div className="mt-4 rounded-md bg-muted p-3 text-sm">
					<p className="font-medium">Catatan pengurus:</p>
					<p className="text-muted-foreground">{r.catatan_pengurus}</p>
				</div>
			) : null}
		</div>
	);
}

function Baris({ k, v }: { k: string; v: string }) {
	return (
		<div className="flex justify-between gap-3">
			<dt className="text-muted-foreground">{k}</dt>
			<dd className="text-right font-medium">{v || "—"}</dd>
		</div>
	);
}
