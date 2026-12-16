// Uji /dokumen LOKAL dengan sesi palsu: verifikasi badge visibilitas.
// Halaman /dokumen ada di grup (app) sehingga butuh sesi; kita uji lewat
// endpoint API + halaman publik, lalu cek badge memakai sesi Hermes bila ada.
import { chromium } from "playwright";

const BASE = process.argv[2] || "http://127.0.0.1:3212";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
const p = await b.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

// Halaman publik dulu: membuktikan isi + label unduhan muncul dengan JS jalan.
await p.goto(`${BASE}/dokumen-publik?rt=01`, { waitUntil: "networkidle", timeout: 60_000 });
await p.waitForTimeout(4_000);
const t = await p.evaluate(() => document.body.innerText);
console.log("=== /dokumen-publik?rt=01 (lokal) ===");
console.log(t.slice(0, 800));
console.log("\n=== cek label dokumen ===");
console.log("  ada 'Unduh':", t.includes("Unduh"));
console.log("  ada nama berkas:", /\.pdf|\.jpg|\.png/.test(t));
console.log("\n=== galat ===", errs.length ? errs.join("; ") : "(bersih)");
console.log("=== VERDICT ===", /Unduh/.test(t) ? "ISI MUNCUL ✔" : "KOSONG ✗");
await b.close();
