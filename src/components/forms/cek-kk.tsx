"use client";

import {
	CheckCircle2,
	Clock,
	MessageSquareWarning,
	Search,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
	PilihRt,
	rtEfektif,
	useDaftarRt,
	withRt,
} from "@/components/forms/pilih-rt";
import { Galat, GalatForm, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Result =
	| { found: false }
	| {
			found: true;
			status_verifikasi: string;
			catatan_verifikasi: string;
	  };

const STATUS_UI: Record<
	string,
	{ icon: typeof Clock; tone: string; label: string; desc: string }
> = {
	"MENUNGGU VERIFIKASI": {
		icon: Clock,
		tone: "text-amber-600",
		label: "Menunggu Verifikasi",
		desc: "Data kamu sudah masuk dan sedang menunggu ditinjau pengurus RT.",
	},
	TERVERIFIKASI: {
		icon: CheckCircle2,
		tone: "text-emerald-600",
		label: "Terverifikasi",
		desc: "Data kamu sudah diverifikasi dan tercatat di sistem. Tidak perlu tindakan lagi.",
	},
	"PERLU PERBAIKAN": {
		icon: MessageSquareWarning,
		tone: "text-red-600",
		label: "Perlu Perbaikan",
		desc: "Pengurus meminta perbaikan data. Silakan hubungi pengurus RT untuk memperbaiki.",
	},
};

export function CekKk() {
	const [noKk, setNoKk] = useState("");
	const [result, setResult] = useState<Result | null>(null);
	const [loading, setLoading] = useState(false);
	const [err, setErr] = useState("");
	const daftarRt = useDaftarRt();
	const [rtDipilih, setRtDipilih] = useState("");
	const rt = rtEfektif(daftarRt, rtDipilih);

	async function check() {
		setErr("");
		setResult(null);
		if (!/^\d{16}$/.test(noKk.trim())) {
			setErr("Nomor KK harus 16 digit angka.");
			return;
		}
		if ((daftarRt?.length ?? 0) > 1 && !rt) {
			setErr("Pilih RT kamu dulu.");
			return;
		}
		setLoading(true);
		try {
			const res = await fetch(withRt("/api/v1/publik/cek-kk", rt), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ no_kk: noKk.trim() }),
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
		// Satu kotak isian 16 digit: dibiarkan selebar kolom, kotaknya jadi
		// ~900px untuk nomor sependek itu.
		<div className="max-w-xl space-y-4">
			<PilihRt daftar={daftarRt} value={rtDipilih} onChange={setRtDipilih} />
			<div className="flex gap-2">
				<Input
					inputMode="numeric"
					autoComplete="off"
					maxLength={16}
					placeholder="16 digit nomor KK"
					aria-label="Nomor Kartu Keluarga, 16 digit"
					value={noKk}
					onChange={(e) => {
						setNoKk(e.target.value.replace(/\D/g, "").slice(0, 16));
						setErr("");
					}}
					onKeyDown={(e) => e.key === "Enter" && check()}
					className="h-11"
					aria-invalid={Boolean(err) || undefined}
				/>
				<Button
					onClick={check}
					disabled={loading || noKk.length !== 16}
					className="h-11"
				>
					<Search className="size-4" /> {loading ? "Cek…" : "Cek"}
				</Button>
			</div>
			{/* Live counter: the length rule is visible before submitting, so the
			    error below is a fallback rather than the first hint. */}
			{noKk.length > 0 && noKk.length < 16 ? (
				<p className="text-muted-foreground text-xs">
					{noKk.length}/16 digit — kurang {16 - noKk.length} digit lagi.
				</p>
			) : null}
			<GalatForm pesan={err} />

			{result && !result.found ? (
				<Kosong
					ikon="cekGagal"
					judul="Nomor KK tidak ditemukan."
					petunjuk={
						<>
							Pastikan nomornya benar, atau{" "}
							<Link
								href="/daftar-kk"
								className="text-primary underline underline-offset-4"
							>
								daftarkan data keluarga
							</Link>{" "}
							dulu.
						</>
					}
				/>
			) : null}

			{result?.found ? <StatusView result={result} /> : null}
		</div>
	);
}

function StatusView({ result }: { result: Extract<Result, { found: true }> }) {
	const ui = STATUS_UI[result.status_verifikasi] ?? {
		icon: Clock,
		tone: "text-muted-foreground",
		label: result.status_verifikasi,
		desc: "",
	};
	const Icon = ui.icon;
	return (
		<div className="rounded-lg border p-5 text-center">
			<Icon className={`mx-auto size-10 ${ui.tone}`} />
			<p className="mt-3 font-semibold text-lg">{ui.label}</p>
			{ui.desc ? <p className="mt-2 text-sm">{ui.desc}</p> : null}
			{result.catatan_verifikasi ? (
				<Galat
					ikon={null}
					className="mt-3 text-left"
					judul="Catatan pengurus:"
					pesan={result.catatan_verifikasi}
				/>
			) : null}
		</div>
	);
}
