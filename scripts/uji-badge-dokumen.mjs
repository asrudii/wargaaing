// Cek badge visibilitas di /dokumen (butuh sesi jika halaman memblokir tamu).
// Dijalankan dari root repo supaya `playwright` bisa diresolusi.
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
const p = await b.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

await p.goto("http://localhost:3000/dokumen", { waitUntil: "networkidle", timeout: 60_000 });
await p.waitForTimeout(5_000);

const t = await p.evaluate(() => document.body.innerText);
console.log("=== URL akhir ===", p.url());
console.log("=== TEKS /dokumen ===");
console.log(t.slice(0, 900));
console.log("\n=== badge yang terlihat ===");
for (const kata of ["Bisa diunduh siapa saja", "Bisa diunduh warga", "Pengurus saja"]) {
	if (t.includes(kata)) console.log("  ADA:", kata);
}
console.log("\n=== galat ===", errs.length ? errs.join("; ") : "(bersih)");
await b.close();
