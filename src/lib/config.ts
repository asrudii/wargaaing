/**
 * Server-side environment access. Fails fast at boot if a required
 * secret is missing — better a clear error than a 500 at runtime.
 * Never import this into a client component.
 */

function required(name: string): string {
	const v = process.env[name];
	if (!v) throw new Error(`Missing required env var: ${name}`);
	return v;
}

export const env = {
	authSecret: () => required("AUTH_SECRET"),
	googleClientId: () => required("AUTH_GOOGLE_ID"),
	googleClientSecret: () => required("AUTH_GOOGLE_SECRET"),
	serviceAccountEmail: () => required("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
	/** Base64-encoded PEM. Decoded on use. */
	privateKey: () =>
		Buffer.from(required("GOOGLE_PRIVATE_KEY_B64"), "base64").toString("utf8"),
	spreadsheetId: () => required("SPREADSHEET_ID"),
	cronSecret: () => required("CRON_SECRET"),
	/** Bootstrap password login (before users-sheet M1). Optional. */
	bootstrapEmail: () =>
		(process.env.BOOTSTRAP_EMAIL ?? "").trim().toLowerCase() || null,
	/** scrypt hash "<saltHex>:<hashHex>" from lib/auth/password.hashPassword. */
	bootstrapPasswordHash: () =>
		process.env.BOOTSTRAP_PASSWORD_HASH?.trim() || null,
	superadminEmails: () =>
		(process.env.SUPERADMIN_EMAILS ?? "")
			.split(",")
			.map((s) => s.trim().toLowerCase())
			.filter(Boolean),
	/** AI vision (scan KK). Optional — absent = fitur AI mati. */
	aiBaseUrl: () =>
		(process.env.AI_BASE_URL ?? "").trim().replace(/\/$/, "") || null,
	aiApiKey: () => process.env.AI_API_KEY?.trim() || null,
	aiVisionModel: () => (process.env.AI_VISION_MODEL ?? "tabi").trim(),
	/**
	 * Notifikasi dorong ke grup pengurus. Optional — kalau salah satu kosong,
	 * fitur dorong mati total dan aplikasi tetap jalan normal.
	 */
	telegramBotToken: () => process.env.TELEGRAM_BOT_TOKEN?.trim() || null,
	telegramChatId: () => process.env.TELEGRAM_CHAT_ID?.trim() || null,
	/**
	 * Base URL absolut aplikasi — untuk link di notifikasi Telegram pengurus
	 * dan QR di surat cetak. TIDAK boleh ada domain hardcode di mana pun.
	 *
	 * Produksi: wajib diset via NEXT_PUBLIC_BASE_URL. Kalau kosong → throw
	 * (lebih baik gagal keras daripada surat fisik membawa QR ke domain lama).
	 * Dev: fallback ke http://localhost:3000.
	 */
	baseUrl: () => {
		const v = process.env.NEXT_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
		if (v) return v;
		if (process.env.NODE_ENV === "production") {
			throw new Error(
				"NEXT_PUBLIC_BASE_URL wajib diisi di produksi. Domain hardcode dilarang — QR surat fisik membawa domain lama tanpa terdeteksi.",
			);
		}
		return "http://localhost:3000";
	},
} as const;

/** Public single-tenant address defaults (§7.2). Safe on client. */
export const rtConfig = {
	rt: process.env.NEXT_PUBLIC_RT ?? "",
	rw: process.env.NEXT_PUBLIC_RW ?? "",
	kelurahan_desa: process.env.NEXT_PUBLIC_KELURAHAN ?? "",
	kecamatan: process.env.NEXT_PUBLIC_KECAMATAN ?? "",
	kabupaten_kota: process.env.NEXT_PUBLIC_KOTA ?? "",
	provinsi: process.env.NEXT_PUBLIC_PROVINSI ?? "",
} as const;
