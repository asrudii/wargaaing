"use client";

import { Copy, Loader2, Send } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import {
	PilihRt,
	rtEfektif,
	useDaftarRt,
	withRt,
} from "@/components/forms/pilih-rt";
import { HpInput } from "@/components/shared/digits-input";
import { Field } from "@/components/shared/field";
import { GalatForm } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
	KATEGORI_ADUAN,
	pengaduanCreateSchema,
	URGENSI_ADUAN,
} from "@/lib/schemas/pengaduan";

/**
 * Form aduan warga (tanpa akun). PRD §5.
 *
 * Satu halaman, tanpa wizard: aduan itu keluhan singkat, bukan pendaftaran
 * data — memecahnya jadi beberapa langkah hanya menambah friksi.
 * Setelah terkirim, nomor tiket tampil besar dan bisa dicopy; itu satu-satunya
 * cara warga melacak aduannya.
 */

type Errors = Record<string, string>;

const MAX_ISI = 2000;

export function PengaduanForm() {
	const openedAt = useRef(Date.now());
	const [hp, setHp] = useState("");
	const [nama, setNama] = useState("");
	const [kategori, setKategori] = useState<string>("");
	const [urgensi, setUrgensi] = useState<string>("Sedang");
	const [lokasi, setLokasi] = useState("");
	const [isi, setIsi] = useState("");
	const [consent, setConsent] = useState(false);
	const [honeypot, setHoneypot] = useState("");
	const [errors, setErrors] = useState<Errors>({});
	const [sending, setSending] = useState(false);
	const [tiket, setTiket] = useState<string | null>(null);
	const [fatal, setFatal] = useState("");
	const daftarRt = useDaftarRt();
	const [rtDipilih, setRtDipilih] = useState("");
	const rt = rtEfektif(daftarRt, rtDipilih);

	async function submit() {
		setFatal("");
		const payload = {
			nama_pelapor: nama,
			no_hp_pelapor: hp,
			kategori,
			urgensi,
			lokasi,
			isi_aduan: isi,
			consent_pdp: consent,
		};
		const parsed = pengaduanCreateSchema.safeParse(payload);
		if (!parsed.success) {
			const next: Errors = {};
			for (const iss of parsed.error.issues) {
				const key = String(iss.path[0] ?? "");
				if (!next[key]) next[key] = iss.message;
			}
			setErrors(next);
			return;
		}
		if ((daftarRt?.length ?? 0) > 1 && !rt) {
			setErrors({ id_rt: "Pilih RT kamu dulu." });
			return;
		}
		setErrors({});
		setSending(true);
		try {
			const res = await fetch(withRt("/api/v1/publik/pengaduan", rt), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					...payload,
					_hp: honeypot,
					_t: openedAt.current,
				}),
			});
			const body = await res.json();
			if (!res.ok) {
				setFatal(
					body?.error?.message ?? "Gagal mengirim aduan. Coba lagi sebentar.",
				);
				return;
			}
			setTiket(body.data?.nomor_tiket || "");
		} catch {
			setFatal("Tidak ada koneksi. Aduan belum terkirim — coba lagi.");
		} finally {
			setSending(false);
		}
	}

	if (tiket !== null) return <Sukses tiket={tiket} />;

	return (
		// Baris input selebar layar lebih sulit diisi: mata kehilangan
		// pasangan label-kolomnya.
		<div className="max-w-2xl space-y-5">
			<p className="text-muted-foreground text-xs">
				Kolom bertanda <span className="text-destructive">*</span> wajib diisi.
			</p>

			<PilihRt
				daftar={daftarRt}
				value={rtDipilih}
				onChange={setRtDipilih}
				error={errors.id_rt}
			/>

			<Field label="Nama kamu" required error={errors.nama_pelapor}>
				<Input
					value={nama}
					onChange={(e) => setNama(e.target.value)}
					placeholder="Nama lengkap"
					autoComplete="name"
					className="h-11"
					aria-invalid={Boolean(errors.nama_pelapor) || undefined}
				/>
			</Field>

			<Field
				label="No. HP / WhatsApp"
				required
				error={errors.no_hp_pelapor}
				hint="Dipakai pengurus untuk menghubungi kamu. Tidak ditampilkan ke warga lain."
			>
				<HpInput
					value={hp}
					onChange={(e) => setHp(e.target.value)}
					inputMode="tel"
					autoComplete="tel"
					placeholder="081234567890"
					className="h-11"
					aria-invalid={Boolean(errors.no_hp_pelapor) || undefined}
				/>
			</Field>

			<Field label="Kategori" required error={errors.kategori}>
				{(a11y) => (
					<Select value={kategori} onValueChange={setKategori}>
						<SelectTrigger {...a11y} className="h-11 w-full">
							<SelectValue placeholder="Pilih kategori aduan" />
						</SelectTrigger>
						<SelectContent>
							{KATEGORI_ADUAN.map((k) => (
								<SelectItem key={k} value={k}>
									{k}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</Field>

			<Field label="Lokasi" required error={errors.lokasi}>
				<Input
					value={lokasi}
					onChange={(e) => setLokasi(e.target.value)}
					placeholder="Contoh: Jl. Melati depan pos ronda"
					className="h-11"
					aria-invalid={Boolean(errors.lokasi) || undefined}
				/>
			</Field>

			<Field label="Tingkat urgensi">
				{(a11y) => (
					<Select value={urgensi} onValueChange={setUrgensi}>
						<SelectTrigger {...a11y} className="h-11 w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{URGENSI_ADUAN.map((u) => (
								<SelectItem key={u} value={u}>
									{u}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</Field>

			<Field
				label="Isi aduan"
				required
				error={errors.isi_aduan}
				hint={`Sisa huruf: ${MAX_ISI - isi.length}. Ceritakan apa yang terjadi, sejak kapan, dan dampaknya.`}
			>
				<Textarea
					value={isi}
					onChange={(e) => setIsi(e.target.value.slice(0, MAX_ISI))}
					rows={5}
					placeholder="Contoh: Sampah menumpuk di depan pos ronda sudah tiga hari, mulai bau dan banyak lalat."
					aria-invalid={Boolean(errors.isi_aduan) || undefined}
				/>
			</Field>

			{/* Honeypot: manusia tidak pernah melihat ini. Bot yang autofill ketahuan. */}
			<div className="hidden" aria-hidden="true">
				<label htmlFor="_hp">Jangan diisi</label>
				<input
					id="_hp"
					name="_hp"
					tabIndex={-1}
					autoComplete="off"
					value={honeypot}
					onChange={(e) => setHoneypot(e.target.value)}
				/>
			</div>

			<Card className="gap-0 p-4">
				{/* htmlFor/id, not a wrapping label: Radix Checkbox renders a button,
				    which a <label> can't be associated with. */}
				<div className="flex items-start gap-3">
					<Checkbox
						id="consent_pdp"
						checked={consent}
						onCheckedChange={(v) => setConsent(v === true)}
						className="mt-0.5"
						aria-invalid={Boolean(errors.consent_pdp) || undefined}
					/>
					<Label
						htmlFor="consent_pdp"
						className="cursor-pointer text-sm leading-relaxed"
					>
						Saya setuju nama dan nomor HP saya disimpan dan dipakai pengurus RT
						untuk menindaklanjuti aduan ini, sesuai UU No. 27/2022 tentang
						Pelindungan Data Pribadi. Aduan saya tidak ditampilkan ke publik.
						<span className="text-destructive"> *</span>
					</Label>
				</div>
				{errors.consent_pdp ? (
					<p className="mt-2 text-destructive text-sm">{errors.consent_pdp}</p>
				) : null}
			</Card>

			<GalatForm pesan={fatal} />

			<Button onClick={submit} disabled={sending} className="h-11 w-full">
				{sending ? (
					<>
						<Loader2 className="size-4 animate-spin" /> Mengirim…
					</>
				) : (
					<>
						<Send className="size-4" /> Kirim Aduan
					</>
				)}
			</Button>
		</div>
	);
}

/** Layar sukses: tiket adalah satu-satunya pegangan warga, jadi dibuat menonjol. */
function Sukses({ tiket }: { tiket: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="space-y-5 text-center">
			<div className="rounded-lg border bg-emerald-50 p-6 dark:bg-emerald-950/30">
				<p className="font-medium text-sm">Aduan kamu sudah terkirim</p>
				<p className="mt-3 text-muted-foreground text-xs">Nomor tiket</p>
				<p className="select-all font-bold font-mono text-2xl tracking-wide">
					{tiket || "—"}
				</p>
				{tiket ? (
					<Button
						variant="outline"
						className="mt-3 h-10"
						onClick={() => {
							navigator.clipboard?.writeText(tiket).then(
								() => setCopied(true),
								() => setCopied(false),
							);
						}}
					>
						<Copy className="size-4" /> {copied ? "Tersalin" : "Salin tiket"}
					</Button>
				) : null}
			</div>

			<p className="text-muted-foreground text-sm leading-relaxed">
				Simpan nomor tiket ini. Pakai nomor itu untuk mengecek perkembangan
				aduanmu — pengurus akan menindaklanjuti dan mencatat hasilnya di sana.
			</p>

			{/* Tanpa tombol "Kembali ke beranda": halaman /pengaduan sudah
			    memasang PublicHeader dengan TombolKembali di ATAS. Mengulanginya
			    di sini membuat dua tombol sama di dua posisi berbeda. */}
			<Button asChild className="h-11">
				<Link href={`/cek-aduan?tiket=${encodeURIComponent(tiket)}`}>
					Cek status aduan
				</Link>
			</Button>
		</div>
	);
}
