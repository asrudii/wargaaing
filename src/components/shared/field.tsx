"use client";

import { cloneElement, useId } from "react";
import { Label } from "@/components/ui/label";

/**
 * Satu komponen Field untuk SEMUA form.
 *
 * Sebelumnya ada 3 salinan dengan kemampuan berbeda. Yang di
 * `keluarga-edit-form.tsx` tidak punya `htmlFor`, jadi:
 *   - pembaca layar tidak menyebut nama field (warga tunanetra dengar input kosong),
 *   - klik label tidak memfokuskan input (target sentuh hilang di HP),
 *   - `aria-invalid` tidak ada, jadi error tidak diumumkan.
 *
 * Versi ini yang terlengkap, dipakai semua orang. `required` menambah tanda *
 * plus kata untuk pembaca layar; kalau tidak wajib, otomatis diberi
 * "(opsional)" supaya tidak ada yang menulisnya manual di teks label (dan lupa).
 *
 * `children` menerima FUNGSI juga. Alasannya: Radix `Select` tidak menerima
 * `id`/`aria-*` (props-nya berhenti di Root, tidak sampai ke tombol trigger),
 * jadi `cloneElement` tidak bisa menempelkan apa pun di sana — label RT akan
 * menunjuk elemen yang tidak ada. Dengan render-prop, pemanggil memasang
 * atributnya langsung ke `SelectTrigger`:
 *
 *   <Field label="Pilih RT" required error={errs.id_rt}>
 *     {(a11y) => (
 *       <Select value={v} onValueChange={setV}>
 *         <SelectTrigger {...a11y} className="w-full">…</SelectTrigger>
 *       </Select>
 *     )}
 *   </Field>
 */
export function Field({
	label,
	required,
	error,
	hint,
	className,
	children,
}: {
	label: string;
	/** Tandai wajib: bintang merah + kata untuk pembaca layar. */
	required?: boolean;
	error?: string;
	hint?: string;
	className?: string;
	children:
		| React.ReactElement<{
				id?: string;
				"aria-describedby"?: string;
				"aria-invalid"?: boolean;
		  }>
		| ((a11y: {
				id: string;
				"aria-describedby": string | undefined;
				"aria-invalid": boolean | undefined;
		  }) => React.ReactNode);
}) {
	// Hubungkan label ↔ input: pembaca layar & klik label fokus ke input.
	const id = useId();
	const errId = error ? `${id}-err` : undefined;
	const a11y = {
		id,
		"aria-describedby": errId,
		"aria-invalid": error ? true : undefined,
	};
	return (
		<div className={`space-y-1.5 ${className ?? ""}`}>
			<Label htmlFor={id} className="text-sm">
				{label}
				{required ? (
					<>
						<span className="text-destructive"> *</span>
						<span className="sr-only"> wajib diisi</span>
					</>
				) : (
					<span className="text-muted-foreground"> (opsional)</span>
				)}
			</Label>
			{typeof children === "function"
				? children(a11y)
				: cloneElement(children, a11y)}
			{error ? (
				<p id={errId} className="text-destructive text-sm">
					{error}
				</p>
			) : hint ? (
				<p className="text-muted-foreground text-xs">{hint}</p>
			) : null}
		</div>
	);
}
