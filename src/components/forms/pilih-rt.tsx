"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { type RtPilihan } from "@/components/forms/rt-logika";

// Aturan RT (mana yang dipakai, kapan wajib memilih) ada di rt-logika.ts —
// dipisah supaya bisa diuji tanpa React. Di sini hanya komponen + hook-nya.
export {
	perluPilihRt,
	rtEfektif,
	withRt,
	type RtPilihan,
} from "@/components/forms/rt-logika";

/**
 * Pemilih RT untuk form publik (tanpa login).
 *
 * Kenapa perlu: route publik tak punya sesi, jadi RT harus datang dari request.
 * Kalau warga tidak memilih, datanya tak punya tujuan — dan menebak berarti data
 * masuk ke RT orang lain tanpa error.
 *
 * Perilaku:
 * - Hanya satu RT terdaftar  -> otomatis dipilih, pemilih disembunyikan (nol
 *   pertanyaan untuk instalasi satu RT).
 * - Registry kosong          -> mode satu RT, komponen tidak menampilkan apa pun.
 * - Banyak RT                -> wajib pilih; tombol kirim ditahan pemanggil.
 */
export function useDaftarRt(opts?: { skip?: boolean }) {
	const [daftar, setDaftar] = useState<RtPilihan[] | null>(null);

	useEffect(() => {
		if (opts?.skip) {
			setDaftar(null);
			return;
		}
		let batal = false;
		fetch("/api/v1/publik/rt")
			.then((r) => r.json())
			.then((b) => {
				if (!batal) setDaftar((b?.data as RtPilihan[]) ?? []);
			})
			.catch(() => {
				if (!batal) setDaftar([]);
			});
		return () => {
			batal = true;
		};
	}, [opts?.skip]);

	return daftar;
}

export function PilihRt({
	daftar,
	value,
	onChange,
	error,
	className,
}: {
	daftar: RtPilihan[] | null;
	value: string;
	onChange: (idRt: string) => void;
	error?: string;
	className?: string;
}) {
	// Belum dimuat, atau tak ada pilihan yang perlu diambil warga.
	if (daftar === null || daftar.length <= 1) return null;

	return (
		<div className={`space-y-1.5 ${className ?? ""}`}>
			<Label htmlFor="pilih-rt">
				RT kamu <span className="text-red-600">*</span>
			</Label>
			<Select value={value} onValueChange={onChange}>
				<SelectTrigger id="pilih-rt" aria-invalid={!!error}>
					<SelectValue placeholder="Pilih RT" />
				</SelectTrigger>
				<SelectContent>
					{daftar.map((t) => (
						<SelectItem key={t.id_rt} value={t.id_rt}>
							{t.nama_rt || t.id_rt}
							{t.rw ? ` / RW ${t.rw}` : ""}
							{t.kelurahan ? ` — ${t.kelurahan}` : ""}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{error ? <p className="text-red-600 text-sm">{error}</p> : null}
		</div>
	);
}
