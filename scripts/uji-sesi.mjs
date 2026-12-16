/**
 * Bukti bug: buat cookie sesi asli (ditandatangani AUTH_SECRET dari .env),
 * lalu panggil route ber-auth. Bandingkan superadmin env (tanpa id_rt) vs
 * akun ber-id_rt.
 *
 * node --env-file=.env scripts/uji-sesi.mjs
 */
import { encode } from "next-auth/jwt";

const BASE = "http://127.0.0.1:3111";
const COOKIE = "authjs.session-token";
const secret = process.env.AUTH_SECRET;
if (!secret) throw new Error("AUTH_SECRET tak ada di .env");

async function sesi(payload) {
	const token = await encode({
		token: payload,
		secret,
		salt: COOKIE,
		maxAge: 3600,
	});
	return `${COOKIE}=${token}`;
}

const ROUTE = [
	"/api/v1/dashboard/ringkasan",
	"/api/v1/warga",
	"/api/v1/keluarga",
	"/api/v1/users",
];

async function coba(nama, payload) {
	const cookie = await sesi(payload);
	console.log(`\n=== ${nama} ===`);
	for (const r of ROUTE) {
		const res = await fetch(BASE + r, { headers: { cookie } });
		const teks = await res.text();
		const ringkas = teks.slice(0, 110).replace(/\s+/g, " ");
		console.log(`  ${res.status}  ${r}\n        ${ringkas}`);
	}
}

// Superadmin dari SUPERADMIN_EMAILS: callback jwt return lebih awal,
// jadi token TIDAK punya idRt.
await coba("superadmin env (idRt tak ada)", {
	email: "pengurus.contoh@uji.local",
	name: "Pengelola",
	role: "superadmin",
	status: "aktif",
});

// Akun biasa yang barisnya ada di sheet users, id_rt=02.
await coba("akun ber-id_rt (02)", {
	email: "warga.contoh@uji.local",
	name: "Udi",
	role: "superadmin",
	status: "aktif",
	idRt: "02",
});
