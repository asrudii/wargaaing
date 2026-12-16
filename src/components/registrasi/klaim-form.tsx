"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DigitsInput, HpInput } from "@/components/shared/digits-input";
import { Field } from "@/components/shared/field";
import { GalatForm, Memuat } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/api/client";
import { pesanPerField } from "@/lib/api/issues";
import { useKlaimSaya, useSimpanKlaim } from "@/lib/queries/registrasi";

/**
 * Gerbang identitas: pilih RT + nama + KK/NIK/HP, diisi sekali setelah daftar.
 * Tanpa ini Ketua RT tidak punya bahan apa pun untuk memutuskan — email saja
 * tidak memberi tahu warga yang mana.
 *
 * Dipasang di halaman /lengkapi, SEBELUM dashboard (bukan di dalam kartu status
 * seperti dulu). Karena itu setelah simpan komponen ini tidak berhenti di layar
 * "Data terkirim": ia melanjutkan ke /dashboard, tempat warga memeriksa status
 * pendaftarannya. `router.refresh()` dipanggil lebih dulu supaya server
 * component menilai ulang gerbangnya di request yang sama.
 *
 * Dua hal yang dulu menyulitkan warga di sini:
 *   1. Label ditulis pakai <Label> mentah, tanpa htmlFor -> pembaca layar tidak
 *      menyebut nama field, dan klik label tidak memfokuskan input. Kini pakai
 *      `Field` bersama yang mengikat label ke input + menandai wajib/opsional.
 *   2. Error 422 hanya menampilkan pesan PERTAMA di bawah form. Warga
 *      memperbaiki satu, menekan simpan, kena error berikutnya — sampai lima
 *      kali untuk satu kali kirim. Kini tiap pesan menempel di field-nya.
 */
export function KlaimForm() {
	const router = useRouter();
	const { data, isLoading } = useKlaimSaya();
	const simpan = useSimpanKlaim();
	const { data: daftarRt } = useQuery({
		queryKey: ["publik", "rt"],
		queryFn: () =>
			fetch("/api/v1/publik/rt").then((r) => r.json()) as Promise<{
				data: Array<{
					id_rt: string;
					nama_rt: string;
					rw: string;
					kelurahan: string;
				}>;
			}>,
		staleTime: 5 * 60_000,
	});
	const [idRt, setIdRt] = useState("");
	const [noKk, setNoKk] = useState("");
	const [nik, setNik] = useState("");
	const [nama, setNama] = useState("");
	const [noHp, setNoHp] = useState("");
	const [errs, setErrs] = useState<Record<string, string>>({});
	const [siap, setSiap] = useState(false);

	// Isi awal dari klaim yang sudah tersimpan (warga sering kembali memperbaiki).
	//
	// WAJIB di dalam `useEffect`, bukan langsung di badan render. Menyet state
	// saat render membuat React menyelesaikan render lalu LANGSUNG memicu render
	// kedua di komponen lain — di produksi itu muncul sebagai error #441
	// ("An error occurred in the Server Components render"), dan bentuk yang
	// terlihat di layar adalah halaman yang tidak pernah selesai memuat.
	useEffect(() => {
		if (!data || siap) return;
		setIdRt(data.id_rt ?? "");
		setNoKk(data.no_kk);
		setNik(data.nik);
		setNama(data.nama);
		setNoHp(data.no_hp);
		setSiap(true);
	}, [data, siap]);

	async function kirim(e: React.FormEvent) {
		e.preventDefault();
		setErrs({});
		try {
			await simpan.mutateAsync({
				id_rt: idRt,
				no_kk: noKk,
				nik,
				nama,
				no_hp: noHp,
			});
			// Lanjut ke dashboard: di sanalah status pendaftaran diperiksa. Kalau
			// data masih kurang (mis. nama terisi spasi), gerbang di layout
			// memantulkan kembali ke sini — jadi tidak ada jalan masuk yang bocor.
			router.replace("/dashboard");
			router.refresh();
		} catch (err) {
			// 422: tempelkan tiap pesan ke field-nya, supaya sekali kirim semua
			// yang salah kelihatan. Sisanya (409 sudah aktif, 401, jaringan)
			// tetap satu pesan di bawah form.
			const perField =
				err instanceof ApiError && err.code === "VALIDATION"
					? pesanPerField(err.issues)
					: {};
			setErrs(
				Object.keys(perField).length
					? perField
					: {
							_:
								err instanceof ApiError ? err.message : "Gagal menyimpan data.",
						},
			);
		}
	}

	if (isLoading) {
		return <Memuat className="py-6" />;
	}

	const tersimpan = !!data?.nik;

	return (
		<form onSubmit={kirim} className="space-y-4 text-left">
			{tersimpan ? (
				<p className="rounded-lg bg-muted/60 px-3 py-2 text-muted-foreground text-xs">
					Data kamu sudah dikirim ke pengurus. Kamu masih bisa memperbaikinya
					selama belum disetujui.
				</p>
			) : null}

			<Field label="Pilih RT" required error={errs.id_rt}>
				{(a11y) => (
					<Select value={idRt} onValueChange={setIdRt}>
						<SelectTrigger {...a11y} className="w-full">
							<SelectValue placeholder="Pilih RT kamu" />
						</SelectTrigger>
						<SelectContent>
							{(daftarRt?.data ?? []).map((rt) => (
								<SelectItem key={rt.id_rt} value={rt.id_rt}>
									{rt.nama_rt} — RW {rt.rw} ({rt.kelurahan})
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</Field>

			<Field
				label="Nama lengkap sesuai KTP"
				required
				error={errs.nama}
				hint="Tulis persis seperti di KTP, bukan nama panggilan."
			>
				<Input
					value={nama}
					onChange={(e) => setNama(e.target.value)}
					placeholder="Contoh: Asep Rudi"
					autoComplete="name"
					required
				/>
			</Field>

			<Field
				label="No. Kartu Keluarga"
				error={errs.no_kk}
				hint="Boleh dikosongkan kalau belum ada. Isi 16 digit kalau sudah ada."
			>
				<DigitsInput
					value={noKk}
					onChange={(e) => setNoKk(e.target.value)}
					maxLength={16}
					placeholder="16 digit"
				/>
			</Field>

			<Field
				label="NIK kamu"
				error={errs.nik}
				hint="NIK milikmu sendiri, bukan NIK kepala keluarga. Boleh dikosongkan."
			>
				<DigitsInput
					value={nik}
					onChange={(e) => setNik(e.target.value)}
					maxLength={16}
					placeholder="16 digit"
				/>
			</Field>

			<Field
				label="No. HP aktif"
				error={errs.no_hp}
				hint="Dipakai pengurus kalau perlu memastikan datamu. Boleh dikosongkan."
			>
				<HpInput
					value={noHp}
					onChange={(e) => setNoHp(e.target.value)}
					placeholder="08xxxxxxxxxx"
					inputMode="tel"
					autoComplete="tel"
				/>
			</Field>

			<GalatForm pesan={errs._} />

			<Button type="submit" disabled={simpan.isPending} className="w-full">
				{simpan.isPending ? (
					<Loader2 className="size-4 animate-spin" />
				) : (
					<Send className="size-4" />
				)}
				{tersimpan ? "Perbarui data" : "Kirim ke pengurus"}
			</Button>
		</form>
	);
}
