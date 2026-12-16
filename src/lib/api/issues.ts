/**
 * Petakan `error.issues` (Zod 422) jadi pesan PER FIELD.
 *
 * Kenapa perlu: form /lengkapi punya 5 field. API mengembalikan satu issue untuk
 * tiap yang salah, tapi `ApiError` cuma menyimpan pesan PERTAMA. Akibatnya warga
 * melihat satu error di bawah form, memperbaikinya, menekan simpan, kena error
 * berikutnya — berulang sampai lima kali untuk satu kali kirim.
 *
 * Dengan peta ini, tiap pesan muncul di bawah input yang salah: sekali kirim,
 * semua yang salah kelihatan.
 */

export type Issue = { path?: unknown; message?: unknown };

/** `{ nama_field: "pesan" }`. Masukan aneh diabaikan, tidak melempar. */
export function pesanPerField(issues: unknown): Record<string, string> {
	if (!Array.isArray(issues)) return {};
	const peta: Record<string, string> = {};
	for (const it of issues) {
		if (!it || typeof it !== "object") continue;
		const { path, message } = it as Issue;
		if (typeof message !== "string" || !message) continue;
		if (!Array.isArray(path) || path.length === 0) continue;
		// path bersarang (mis. ["anggota", 0, "nik"]) -> pakai segmen pertama,
		// karena form mengenal field tingkat atas saja.
		const kunci = String(path[0]);
		if (!kunci || kunci in peta) continue; // issue pertama menang
		peta[kunci] = message;
	}
	return peta;
}
