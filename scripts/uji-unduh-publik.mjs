// Uji unduh TANPA AKUN di staging: klik Unduh, pastikan berkas benar-benar datang.
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
const ctx = await b.newContext({ acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));

await p.goto("http://localhost:3000/dokumen-publik?rt=01", {
	waitUntil: "networkidle",
	timeout: 60_000,
});
await p.waitForTimeout(4_000);

const tautan = await p.$$eval("a[href*='/unduh']", (as) => as.map((a) => a.getAttribute("href")));
console.log("=== tautan unduh yang terlihat ===");
console.log(tautan.length ? tautan.join("\n") : "(tidak ada)");

if (tautan.length) {
	// unduh yang pertama
	const [dl] = await Promise.all([
		p.waitForEvent("download", { timeout: 30_000 }).catch(() => null),
		p.click("a[href*='/unduh']"),
	]);
	if (dl) {
		const nama = dl.suggestedFilename();
		const path = await dl.path();
		const fs = await import("node:fs");
		const ukuran = path ? fs.statSync(path).size : 0;
		console.log(`\n=== UNDUH BERHASIL ===\n  nama: ${nama}\n  ukuran: ${ukuran} byte`);
		console.log("  VERDICT:", ukuran > 0 ? "BERKAS DATANG ✔" : "KOSONG ✗");
	} else {
		console.log("\n=== unduhan tidak terpicu (mungkin <a download> langsung) ===");
	}
}

console.log("\n=== galat ===", errs.length ? errs.join("; ") : "(bersih)");
await b.close();
