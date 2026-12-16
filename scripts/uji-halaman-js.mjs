// Uji STAGING dengan browser sungguhan (JS dieksekusi).
// Dipakai untuk membuktikan /dokumen-publik benar-benar menampilkan isinya,
// bukan sekadar placeholder SSR "Memuat…" yang terlihat lewat curl.
import { chromium } from "playwright";

const URL = process.argv[2] || "http://localhost:3000/dokumen-publik";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
const p = await b.newPage();

const reqs = [];
const errs = [];
p.on("request", (r) => { if (r.url().includes("/api/")) reqs.push(r.url().split("/api/v1")[1]); });
p.on("pageerror", (e) => errs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE: " + m.text()); });

await p.goto(URL, { waitUntil: "networkidle", timeout: 60_000 });
// beri waktu React Query menyelesaikan fetch + render
await p.waitForTimeout(5_000);

const teks = await p.evaluate(() => document.body.innerText);
console.log("=== TEKS HALAMAN (JS sudah jalan) ===");
console.log(teks.slice(0, 1500));
console.log("\n=== REQUEST API DARI BROWSER ===");
console.log(reqs.length ? reqs.join("\n") : "(tidak ada)");
console.log("\n=== GALAT ===");
console.log(errs.length ? errs.join("\n") : "(bersih)");
console.log("\n=== VERDICT ===");
const ok = /RT 0|Pilih RT untuk|Belum ada dokumen publik|Bisa diunduh/.test(teks);
console.log(ok ? "ISI MUNCUL ✔" : "MASIH STUCK ✗");

await b.close();
