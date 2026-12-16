"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { KasBadge } from "@/components/kas/kas-badge";
import { GalatForm, Kosong } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { type DonasiRow, useKontribusiAksi } from "@/lib/queries/donasi";
import { LABEL_METODE, type MetodePembayaran } from "@/lib/schemas/donasi";
import { rupiah } from "@/lib/utils";

/** Label metode untuk baris lama yang kolomnya masih kosong. */
function metode(row: DonasiRow): string {
	const m = row.metode_pembayaran as MetodePembayaran | undefined;
	return (m && LABEL_METODE[m]) || "Metode tidak dicatat";
}

function pesanError(e: unknown): string {
	return (
		(e as { response?: { data?: { error?: { message?: string } } } })?.response
			?.data?.error?.message ?? "Gagal memproses donasi."
	);
}

/**
 * Daftar kontribusi satu kegiatan untuk PENGURUS (§6.5).
 *
 * Dua hal yang ditampilkan dengan sengaja:
 *  - Baris yang sudah dikoreksi tetap tampil (dicoret) — itu bukti auditnya,
 *    sama seperti buku kas. Entri baliknya tampil sebagai baris tersendiri.
 *  - Kontribusi pengurus sendiri diberi tanda dan tombol verifikasinya mati:
 *    server tetap menolaknya, tapi UI tidak boleh menawarkan aksi yang pasti
 *    gagal.
 */
export function KontribusiPanel({
	kontribusi,
	emailSaya,
}: {
	kontribusi: DonasiRow[];
	emailSaya: string;
}) {
	const qc = useQueryClient();
	const aksi = useKontribusiAksi();
	const [tolak, setTolak] = useState<DonasiRow | null>(null);
	const [alasan, setAlasan] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pendingId, setPendingId] = useState<string | null>(null);

	async function jalankan(id: string, body: Record<string, unknown>) {
		setError(null);
		setPendingId(id);
		try {
			await aksi.mutateAsync({ id, ...body } as never);
			setTolak(null);
			setAlasan("");
		} catch (e) {
			setError(pesanError(e));
		} finally {
			setPendingId(null);
		}
	}

	if (kontribusi.length === 0) {
		return (
			<Kosong
				ikon="donasiWarga"
				judul="Belum ada warga yang mencatat donasi untuk kegiatan ini."
			/>
		);
	}

	const menunggu = kontribusi.filter((k) => k.status === "MENUNGGU");

	return (
		<div className="space-y-3">
			<div className="flex items-center justify-between gap-2">
				<p className="font-medium text-sm">
					Daftar donasi masuk{" "}
					<span className="text-muted-foreground">
						({kontribusi.length}
						{menunggu.length > 0 ? `, ${menunggu.length} menunggu` : ""})
					</span>
				</p>
				<Button
					variant="ghost"
					size="sm"
					onClick={() => qc.invalidateQueries({ queryKey: ["donasi"] })}
				>
					Muat ulang
				</Button>
			</div>

			<GalatForm pesan={error} />

			<ul className="space-y-2">
				{kontribusi.map((k) => {
					const tercoret = k._tercoret === "TRUE";
					const storno = k.is_storno === "TRUE";
					const sendiri = k.dibuat_oleh === emailSaya;
					const bisaAksi = k.status === "MENUNGGU";
					return (
						<li
							key={k.id_kontribusi}
							className={
								tercoret
									? "rounded-xl border border-dashed bg-card p-3 opacity-60"
									: "rounded-xl border bg-card p-3"
							}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="min-w-0 space-y-0.5">
									<p
										className={
											tercoret
												? "truncate font-medium text-sm line-through"
												: "truncate font-medium text-sm"
										}
									>
										{k.nama_pemberi || "(tanpa nama)"}
									</p>
									<p className="text-muted-foreground text-xs">
										{k.tanggal}
										{k.catatan_pemberi ? ` · ${k.catatan_pemberi}` : ""}
									</p>
								</div>
								<p className="shrink-0 font-semibold text-sm tabular-nums">
									{rupiah(Number(k.nominal ?? 0))}
								</p>
							</div>

							<div className="mt-2 flex flex-wrap items-center gap-1.5">
								{/* Metode ditampilkan SEBELUM tombol verifikasi/tolak: pengurus
								    mencocokkan mutasi rekening per metode, dan "Tunai" tidak
								    akan pernah muncul di mutasi bank. */}
								<KasBadge tone="biru">{metode(k)}</KasBadge>
								{/* Nominal persis yang dicari di mutasi: dasar + kode unik.
								    Ini angka yang harus dicocokkan, bukan nominal dasarnya. */}
								{Number(k.kode_unik || 0) > 0 ? (
									<KasBadge tone="kuning">
										Transfer {rupiah(Number(k.nominal_transfer || 0))}
									</KasBadge>
								) : null}
								{k.status === "MENUNGGU" ? (
									<KasBadge tone="abu">Menunggu</KasBadge>
								) : k.status === "DIVERIFIKASI" ? (
									<KasBadge tone="hijau">Terverifikasi</KasBadge>
								) : (
									<KasBadge tone="merah">Ditolak</KasBadge>
								)}
								{storno ? <KasBadge tone="biru">Koreksi</KasBadge> : null}
								{sendiri ? <KasBadge tone="abu">Dibuat kamu</KasBadge> : null}
								{k.catatan_pengurus ? (
									<span className="text-muted-foreground text-xs">
										· {k.catatan_pengurus}
									</span>
								) : null}
							</div>

							{sendiri && bisaAksi ? (
								<p className="mt-2 text-muted-foreground text-xs">
									Donasi sendiri tidak bisa kamu verifikasi — minta pengurus
									lain.
								</p>
							) : null}

							{bisaAksi && !sendiri ? (
								<div className="mt-2 flex gap-2">
									<Button
										size="sm"
										disabled={pendingId === k.id_kontribusi}
										onClick={() =>
											jalankan(k.id_kontribusi, { aksi: "verifikasi" })
										}
									>
										<Check className="size-3.5" />
										Verifikasi
									</Button>
									<Button
										size="sm"
										variant="outline"
										disabled={pendingId === k.id_kontribusi}
										onClick={() => {
											setTolak(k);
											setAlasan("");
											setError(null);
										}}
									>
										<X className="size-3.5" />
										Tolak
									</Button>
								</div>
							) : null}

							{k.status === "DIVERIFIKASI" && !tercoret && !storno ? (
								<div className="mt-2">
									<Button
										size="sm"
										variant="ghost"
										disabled={pendingId === k.id_kontribusi}
										onClick={() =>
											jalankan(k.id_kontribusi, { aksi: "storno" })
										}
									>
										<RotateCcw className="size-3.5" />
										Koreksi
									</Button>
								</div>
							) : null}
						</li>
					);
				})}
			</ul>

			<Dialog open={!!tolak} onOpenChange={(v) => !v && setTolak(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Tolak donasi ini?</DialogTitle>
						<DialogDescription>
							Alasan wajib diisi supaya warga tahu kenapa donasinya tidak
							dihitung.
						</DialogDescription>
					</DialogHeader>
					<Textarea
						value={alasan}
						onChange={(e) => setAlasan(e.target.value)}
						placeholder="mis. transfer tidak ditemukan di mutasi rekening"
						maxLength={200}
						rows={3}
					/>
					<GalatForm pesan={error} />
					<DialogFooter>
						<Button variant="ghost" onClick={() => setTolak(null)}>
							Batal
						</Button>
						<Button
							variant="destructive"
							disabled={!alasan.trim() || pendingId === tolak?.id_kontribusi}
							onClick={() =>
								tolak &&
								jalankan(tolak.id_kontribusi, {
									aksi: "tolak",
									catatan_pengurus: alasan,
								})
							}
						>
							Tolak
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
