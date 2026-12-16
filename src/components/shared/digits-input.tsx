"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

/**
 * 16-digit ID input (No. KK / NIK). Strips non-digits and caps the length as the
 * user types, so a typo surfaces at the keystroke instead of after a submit
 * round-trip. The server still validates — this only shortens the feedback loop.
 *
 * Wraps a react-hook-form `register()` spread: pass it through and this keeps
 * RHF's ref/name/onBlur while filtering the value on the way in.
 */
export function DigitsInput({
	onChange,
	maxLength = 16,
	...props
}: ComponentProps<typeof Input> & { maxLength?: number }) {
	return (
		<Input
			inputMode="numeric"
			autoComplete="off"
			maxLength={maxLength}
			onChange={(e) => {
				const clean = e.target.value.replace(/\D/g, "").slice(0, maxLength);
				if (clean !== e.target.value) e.target.value = clean;
				onChange?.(e);
			}}
			{...props}
		/>
	);
}

/**
 * Nomor HP/telepon. Sama seperti DigitsInput, tapi karakter GAYA menulis tetap
 * boleh diketik — `+`, spasi, `-`, `(`, `)` — karena orang menulis nomornya
 * dengan gaya berbeda dan memblokir ketikan itu terasa seperti rusak. Huruf dan
 * simbol lain dibuang di ketikan. Server menormalkan gaya ini (`normalizeHp`)
 * sebelum menyimpan, jadi yang tersimpan selalu digit.
 *
 * ponytail: `+` hanya diizinkan di posisi pertama (kode negara). Mengizinkannya
 * di tengah membuat "+62 812 + 345" lolos ke server.
 */
export function HpInput({
	onChange,
	// 20, bukan 16: "+62 812-3456-7890" panjangnya 17 karakter. Batas 16 memotong
	// angka terakhir nomor yang sah. Server sendiri longgar sampai 16 digit.
	maxLength = 20,
	...props
}: ComponentProps<typeof Input> & { maxLength?: number }) {
	return (
		<Input
			type="tel"
			inputMode="tel"
			autoComplete="tel"
			maxLength={maxLength}
			onChange={(e) => {
				const mentah = e.target.value;
				const plus = mentah.startsWith("+") ? "+" : "";
				const clean = (
					plus + mentah.replace(/[^\d\s()+-]/g, "").replace(/\+/g, "")
				).slice(0, maxLength);
				if (clean !== mentah) e.target.value = clean;
				onChange?.(e);
			}}
			{...props}
		/>
	);
}
