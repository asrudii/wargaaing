"use client";

import { ImageIcon, Loader2, ScanLine } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { withRt } from "@/components/forms/pilih-rt";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
	AGAMA,
	GOLONGAN_DARAH,
	HUBUNGAN,
	type KeluargaCreateForm,
	PENDIDIKAN,
	STATUS_KAWIN,
} from "@/lib/schemas/keluarga";

/** Case-insensitive match of an AI value against a canonical enum. */
function matchEnum<T extends readonly string[]>(
	options: T,
	value: unknown,
	fallback: T[number],
	aliases: Record<string, T[number]> = {},
): T[number] {
	const v = String(value ?? "")
		.trim()
		.toLowerCase();
	if (!v) return fallback;
	if (aliases[v]) return aliases[v];
	const hit = options.find((o) => o.toLowerCase() === v);
	return (hit as T[number]) ?? fallback;
}

/** KK often abbreviates marital status; map to the canonical enum. */
const KAWIN_ALIAS: Record<string, (typeof STATUS_KAWIN)[number]> = {
	kawin: "Kawin Tercatat",
	"belum menikah": "Belum Kawin",
	menikah: "Kawin Tercatat",
};

/** Downscale + JPEG-compress an image file to a data URL (client-side). */
async function fileToCompressedDataUrl(
	file: File,
	maxDim = 1600,
): Promise<string> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
	const w = Math.round(bitmap.width * scale);
	const h = Math.round(bitmap.height * scale);
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas tidak didukung browser ini.");
	ctx.drawImage(bitmap, 0, 0, w, h);
	return canvas.toDataURL("image/jpeg", 0.85);
}

/** Coerce the AI's loose JSON into the form shape (partial — user reviews). */
function toFormValues(
	raw: Record<string, unknown>,
): Partial<KeluargaCreateForm> {
	const s = (v: unknown) => (v == null ? "" : String(v));
	const anggotaRaw = Array.isArray(raw.anggota) ? raw.anggota : [];
	const anggota = anggotaRaw.map((a: Record<string, unknown>) => ({
		nik: s(a.nik),
		nama_lengkap: s(a.nama_lengkap),
		jenis_kelamin: matchEnum(
			["Laki-laki", "Perempuan"] as const,
			a.jenis_kelamin,
			"Laki-laki",
			{ "laki laki": "Laki-laki", pria: "Laki-laki", wanita: "Perempuan" },
		),
		tempat_lahir: s(a.tempat_lahir),
		tanggal_lahir: s(a.tanggal_lahir),
		agama: matchEnum(AGAMA, a.agama, "Islam"),
		pendidikan_terakhir: matchEnum(
			PENDIDIKAN,
			a.pendidikan_terakhir,
			"Tidak/Belum Sekolah",
		),
		jenis_pekerjaan: s(a.jenis_pekerjaan),
		golongan_darah: matchEnum(GOLONGAN_DARAH, a.golongan_darah, "Tidak Tahu"),
		status_perkawinan: matchEnum(
			STATUS_KAWIN,
			a.status_perkawinan,
			"Belum Kawin",
			KAWIN_ALIAS,
		),
		status_hubungan_dalam_keluarga: matchEnum(
			HUBUNGAN,
			a.status_hubungan_dalam_keluarga,
			"Anak",
			{ "kepala keluarga": "Kepala Keluarga" },
		),
		kewarganegaraan: matchEnum(
			["WNI", "WNA"] as const,
			a.kewarganegaraan,
			"WNI",
		),
		no_paspor: "",
		no_kitas_kitap: "",
		nama_ayah: s(a.nama_ayah),
		nama_ibu: s(a.nama_ibu),
		no_telepon: "",
	}));
	return {
		no_kk: s(raw.no_kk),
		alamat: s(raw.alamat),
		blok_gang: s(raw.blok_gang),
		...(anggota.length ? { anggota: anggota as never } : {}),
	};
}

export function ScanKk({
	onExtract,
	rt = "",
}: {
	onExtract: (values: Partial<KeluargaCreateForm>) => void;
	/** RT slug for the scan-kk API (?rt=). Empty = single-RT mode. */
	rt?: string;
}) {
	const [busy, setBusy] = useState(false);
	const [preview, setPreview] = useState<string | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	async function handleFile(file: File) {
		setBusy(true);
		try {
			const dataUrl = await fileToCompressedDataUrl(file);
			setPreview(dataUrl);
			const res = await fetch(withRt("/api/v1/scan-kk", rt), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ imageBase64: dataUrl }),
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body?.error ?? "Gagal membaca foto.");
			const values = toFormValues(body.data ?? {});
			onExtract(values);
			toast.success(
				`Data terbaca (${values.anggota?.length ?? 0} anggota). Periksa & koreksi sebelum simpan.`,
			);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Gagal membaca foto.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<Card>
			<CardContent className="space-y-4 p-5">
				<div className="flex items-start gap-3">
					<div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
						<ScanLine className="size-5" />
					</div>
					<div className="text-sm">
						<p className="font-medium">Isi Otomatis dari Foto KK</p>
						<p className="text-muted-foreground">
							Foto Kartu Keluarga dibaca lalu form terisi sendiri. Hasil{" "}
							<strong>wajib diperiksa</strong> sebelum disimpan — hasil baca
							bisa salah, terutama NIK dan tanggal.
						</p>
					</div>
				</div>

				<input
					ref={inputRef}
					type="file"
					accept="image/*"
					className="hidden"
					onChange={(e) => {
						const f = e.target.files?.[0];
						if (f) handleFile(f);
						e.target.value = "";
					}}
				/>

				{preview ? (
					// biome-ignore lint/performance/noImgElement: transient client-side preview of a data URL, not a served asset
					<img
						src={preview}
						alt="Pratinjau KK"
						className="max-h-48 w-full rounded-md border object-contain"
					/>
				) : null}

				<Button
					type="button"
					variant="outline"
					className="w-full"
					disabled={busy}
					onClick={() => inputRef.current?.click()}
				>
					{busy ? (
						<>
							<Loader2 className="size-4 animate-spin" /> Membaca…
						</>
					) : (
						<>
							<ImageIcon className="size-4" /> Pilih Foto Kartu Keluarga
						</>
					)}
				</Button>

				<p className="text-xs text-muted-foreground">
					Privasi: foto dikirim ke layanan pembaca otomatis di internet untuk
					diproses. Untuk uji coba, gunakan KK contoh.
				</p>
			</CardContent>
		</Card>
	);
}
