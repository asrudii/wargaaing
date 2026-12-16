import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { verifyPassword } from "@/lib/auth/password";
import { env } from "@/lib/config";
import { masukSchema } from "@/lib/schemas/akun";
import {
	cariAkunLengkapUntukMasuk,
	createPendingUser,
	getRawByEmail,
} from "@/lib/sheets/users";

/** App roles, highest last. */
export type Role = "warga" | "sekretaris" | "ketua" | "rw" | "superadmin";

/** Account lifecycle — new logins start pending, no access until approved. */
export type AccountStatus = "pending" | "aktif" | "nonaktif" | "ditolak";

declare module "next-auth" {
	/**
	 * Yang dikembalikan `authorize()` dibawa ke callback `jwt`, supaya ia tak
	 * perlu membaca tab `users` lagi saat sign-in (kuota Sheets 60 baca/menit).
	 */
	interface User {
		role?: Role;
		status?: AccountStatus;
		idKeluargaTerkait?: string | null;
		idRt?: string | null;
	}

	interface Session {
		user: {
			email: string;
			name?: string | null;
			image?: string | null;
			role: Role;
			status: AccountStatus;
			idKeluargaTerkait?: string | null;
			/** RT pemilik akun (multi-tenant). null = belum terhubung. */
			idRt?: string | null;
		};
	}
}

declare module "@auth/core/jwt" {
	interface JWT {
		role?: Role;
		status?: AccountStatus;
		idKeluargaTerkait?: string | null;
		idRt?: string | null;
	}
}

export const { handlers, auth, signIn, signOut } = NextAuth({
	trustHost: true,
	providers: [
		Google({
			clientId: env.googleClientId(),
			clientSecret: env.googleClientSecret(),
		}),
		Credentials({
			credentials: {
				identitas: { label: "Username atau email", type: "text" },
				password: { label: "Kata sandi", type: "password" },
			},
			async authorize(raw) {
				const parsed = masukSchema.safeParse(raw);
				if (!parsed.success) return null;
				const { identitas, password } = parsed.data;

				// 1) Akun bootstrap dari env — jalur pemulihan kalau sheet rusak
				//    atau superadmin terkunci. Diperiksa lebih dulu karena ia
				//    tidak punya baris di tab `users`.
				const bootEmail = env.bootstrapEmail();
				const bootHash = env.bootstrapPasswordHash();
				if (bootEmail && bootHash) {
					const cocokEmail = identitas.toLowerCase() === bootEmail;
					// Username bootstrap = bagian sebelum "@" (mis. `staging`).
					const cocokUser = identitas.toLowerCase() === bootEmail.split("@")[0];
					if ((cocokEmail || cocokUser) && verifyPassword(password, bootHash)) {
						return { email: bootEmail, name: bootEmail };
					}
				}

				// 2) Akun warga: username ATAU email, hash dari tab `users`.
				//    SATU pembacaan untuk baris + hash (dulu dua, plus satu lagi
				//    di callback `jwt`). Kuota Sheets 60 baca/menit untuk seluruh
				//    aplikasi — lihat catatan di `cariAkunLengkapUntukMasuk`.
				const akun = await cariAkunLengkapUntukMasuk(identitas);
				if (!akun) return null;
				// Tanpa hash = akun Google saja. Jangan loloskan: itu akan
				// membuat akun Google bisa dimasuki kata sandi apa pun.
				if (!akun.kataSandiHash) return null;
				if (!verifyPassword(password, akun.kataSandiHash)) return null;

				// Bawa role/status/RT serta-merta: callback `jwt` memakainya
				// langsung sehingga tak perlu membaca tab `users` lagi.
				return {
					email: akun.user.email,
					name: akun.user.nama || akun.user.email,
					role: akun.user.role,
					status: akun.user.status,
					idKeluargaTerkait: akun.user.idKeluargaTerkait,
					idRt: akun.user.idRt,
				};
			},
		}),
	],
	session: { strategy: "jwt" },
	pages: { signIn: "/masuk" },
	callbacks: {
		async jwt({ token, user }) {
			const email = token.email?.toLowerCase();
			if (!email) return token;

			// Bootstrap superadmins from env — no self-service escalation (§6.3).
			if (
				env.superadminEmails().includes(email) ||
				email === env.bootstrapEmail()
			) {
				token.role = "superadmin";
				token.status = "aktif";
				return token;
			}

			// Saat SIGN-IN lewat credentials, `authorize()` sudah membaca barisnya
			// dan menitipkan role/status/RT di sini — pakai itu, jangan baca tab
			// `users` sekali lagi (kuota Sheets 60 baca/menit). Google TIDAK
			// menitipkan `role`, jadi jalur itu tetap lewat pembacaan di bawah.
			if (user && typeof user.role === "string") {
				token.role = user.role;
				token.status = user.status ?? "pending";
				token.idKeluargaTerkait = user.idKeluargaTerkait ?? null;
				token.idRt = user.idRt ?? null;
				return token;
			}

			// Existing user? Read role + status. Absent = first login → register
			// as pending (no access until a superadmin approves, §6.3).
			let baris = await getRawByEmail(email);
			if (!baris) {
				baris = await createPendingUser(email, token.name ?? email);
			}
			token.role = baris.role;
			token.status = baris.status;
			token.idKeluargaTerkait = baris.idKeluargaTerkait ?? null;
			token.idRt = baris.idRt ?? null;
			return token;
		},
		async session({ session, token }) {
			if (session.user) {
				session.user.role = (token.role as Role) ?? "warga";
				session.user.status = (token.status as AccountStatus) ?? "pending";
				session.user.idKeluargaTerkait =
					(token.idKeluargaTerkait as string | null) ?? null;
				session.user.idRt = (token.idRt as string | null) ?? null;
			}
			return session;
		},
	},
});
