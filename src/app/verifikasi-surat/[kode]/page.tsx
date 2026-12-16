import { AlertTriangle, BadgeCheck, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { verifikasiSurat } from "@/lib/services/surat";

export const metadata: Metadata = {
	title: "Verifikasi Surat — Dayamekar",
	robots: { index: false, follow: false },
};

const BULAN = [
	"Januari",
	"Februari",
	"Maret",
	"April",
	"Mei",
	"Juni",
	"Juli",
	"Agustus",
	"September",
	"Oktober",
	"November",
	"Desember",
];

function tgl(iso?: string): string {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "—";
	return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Halaman verifikasi keaslian surat (PRD §4.5). Dibuka dengan memindai QR di
 * kertas, jadi PUBLIK tanpa login. Sengaja hanya menampilkan data minimum —
 * nama disamarkan, tanpa NIK/alamat/keperluan (UU 27/2022).
 *
 * Server Component: memanggil service langsung, tidak lewat fetch, supaya QR
 * yang dipindai langsung menampilkan hasil tanpa layar loading.
 */
export default async function VerifikasiPage({
	params,
}: {
	params: Promise<{ kode: string }>;
}) {
	const { kode } = await params;
	const h = await verifikasiSurat(kode);

	return (
		// Dipindai dari HP, jadi kartunya tetap sempit; di layar besar ia
		// ditengahkan, bukan menempel di ujung atas.
		<div className="grid min-h-svh w-full place-items-center px-4 py-10">
			<div className="w-full max-w-md rounded-xl border p-6 text-center md:p-8">
				{!h.ditemukan ? (
					<>
						<XCircle className="mx-auto size-12 text-red-600" />
						<h1 className="mt-3 font-semibold text-lg">
							Surat tidak ditemukan
						</h1>
						<p className="mt-1 text-muted-foreground text-sm">
							Kode <span className="font-mono">{kode}</span> tidak terdaftar di
							sistem Dayamekar. Surat dengan kode ini{" "}
							<strong>tidak diterbitkan oleh RT ini</strong>.
						</p>
					</>
				) : h.status === "BERLAKU" ? (
					<>
						<BadgeCheck className="mx-auto size-12 text-emerald-600" />
						<h1 className="mt-3 font-semibold text-lg">Surat Terdaftar</h1>
						<p className="mt-1 text-muted-foreground text-sm">
							Nomor surat ini benar diterbitkan dari sistem Dayamekar.
						</p>
					</>
				) : (
					<>
						<AlertTriangle className="mx-auto size-12 text-amber-600" />
						<h1 className="mt-3 font-semibold text-lg">
							{h.status === "DIBATALKAN"
								? "Surat Dibatalkan"
								: "Surat Kedaluwarsa"}
						</h1>
						<p className="mt-1 text-muted-foreground text-sm">
							{h.status === "DIBATALKAN"
								? "Surat ini pernah diterbitkan, tetapi sudah dibatalkan dan tidak berlaku."
								: "Surat ini sudah melewati masa berlaku 30 hari."}
						</p>
					</>
				)}

				{h.ditemukan ? (
					<dl className="mt-5 space-y-2 border-t pt-4 text-left text-sm">
						<Baris k="Jenis surat" v={h.jenis_surat ?? "—"} />
						<Baris k="Nomor surat" v={h.nomor_surat ?? "—"} />
						<Baris k="Pemohon" v={h.nama_disamarkan ?? "—"} />
						<Baris k="Tanggal terbit" v={tgl(h.tanggal_terbit)} />
						<Baris k="Berlaku sampai" v={tgl(h.berlaku_sampai)} />
					</dl>
				) : null}

				<div className="mt-5 rounded-lg bg-muted p-3 text-left text-xs leading-relaxed">
					Halaman ini hanya memastikan <strong>nomor surat</strong> benar
					terdaftar. Keabsahan surat tetap bergantung pada tanda tangan dan cap
					basah Ketua RT pada lembar aslinya.
				</div>

				<Button asChild variant="outline" className="mt-4 h-11 w-full">
					<Link href="/">Beranda Dayamekar</Link>
				</Button>
			</div>
		</div>
	);
}

function Baris({ k, v }: { k: string; v: string }) {
	return (
		<div className="flex justify-between gap-3">
			<dt className="shrink-0 text-muted-foreground">{k}</dt>
			<dd className="text-right font-medium">{v}</dd>
		</div>
	);
}
