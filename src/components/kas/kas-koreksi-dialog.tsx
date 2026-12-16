"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { type KasRow, useKasKoreksi, useKasRwKoreksi } from "@/lib/queries/kas";
import { MAKS_KETERANGAN } from "@/lib/schemas/kas";
import { rupiah } from "@/lib/utils";

/**
 * Koreksi transaksi lewat ENTRI BALIK (PRD §4.1 langkah 4, §3).
 *
 * Dialog ini sengaja TIDAK menawarkan "edit nilainya jadi X" — buku kas
 * append-only, dan mengubah baris lama berarti menghapus jejak. Yang dilakukan:
 * menulis entri lawan bertanggal sama, keterangan otomatis "Koreksi: …".
 */
export function KasKoreksiDialog({
	row,
	onClose,
	buku = "rt",
}: {
	row: KasRow | null;
	onClose: () => void;
	/** Buku mana yang dikoreksi — lihat `KasCatatDialog`. */
	buku?: "rt" | "rw";
}) {
	const [keterangan, setKeterangan] = useState("");
	// Kedua hook dipanggil tanpa syarat (aturan hook React), lalu dipilih.
	const koreksiRt = useKasKoreksi();
	const koreksiRw = useKasRwKoreksi();
	const mutation = buku === "rw" ? koreksiRw : koreksiRt;

	function submit() {
		if (!row) return;
		mutation.mutate(
			{ id: row.id_kas, keterangan: keterangan.trim() || undefined },
			{
				onSuccess: () => {
					toast.success("Transaksi dikoreksi");
					setKeterangan("");
					onClose();
				},
				onError: (e) =>
					toast.error(
						e instanceof ApiError ? e.message : "Gagal mengoreksi transaksi",
					),
			},
		);
	}

	return (
		<Dialog open={Boolean(row)} onOpenChange={(v) => (v ? null : onClose())}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Koreksi transaksi</DialogTitle>
					<DialogDescription>
						Entri lawan akan dibuat dengan nominal sama, dan baris aslinya
						dibiarkan di buku (tercoret). Saldo kembali ke angka yang benar.
					</DialogDescription>
				</DialogHeader>

				{row ? (
					<div className="space-y-4">
						<div className="rounded-lg border bg-muted/40 p-3 text-sm">
							<p className="font-medium">{row.keterangan}</p>
							<p className="text-muted-foreground text-xs tabular-nums">
								{row.jenis === "MASUK" ? "+" : "−"}
								{rupiah(Number(row.nominal ?? 0))} · {row.tanggal}
							</p>
						</div>

						<div className="space-y-2">
							<Label htmlFor="kas-koreksi-ket">
								Keterangan pengganti (opsional)
							</Label>
							<Textarea
								id="kas-koreksi-ket"
								placeholder="Contoh: seharusnya Rp50.000, salah ketik"
								maxLength={MAKS_KETERANGAN}
								value={keterangan}
								onChange={(e) => setKeterangan(e.target.value)}
							/>
							<p className="text-muted-foreground text-xs">
								Kosongkan untuk memakai &ldquo;Koreksi: {row.keterangan}&rdquo;.
							</p>
						</div>
					</div>
				) : null}

				<DialogFooter>
					<Button variant="outline" onClick={onClose} className="h-11">
						Batal
					</Button>
					<Button
						onClick={submit}
						disabled={mutation.isPending}
						className="h-11"
					>
						{mutation.isPending ? (
							<Loader2 className="size-4 animate-spin" />
						) : (
							"Ya, koreksi"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
