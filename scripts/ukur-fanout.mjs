/**
 * Ukur biaya fan-out lintas-RT: berapa panggilan Sheets, berapa lama.
 * READ ONLY. node --env-file=.env scripts/ukur-fanout.mjs
 */
import { google } from "googleapis";

const auth = new google.auth.JWT({
	email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
	key: Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64, "base64").toString(
		"utf8",
	),
	scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

const reg = await sheets.spreadsheets.values.get({
	spreadsheetId: process.env.SPREADSHEET_ID,
	range: "rt",
});
const [h, ...body] = reg.data.values;
const iId = h.indexOf("id_rt");
const iSheet = h.indexOf("spreadsheet_id");
const rts = body.map((r) => ({ id: r[iId], sheet: r[iSheet] }));

// Cara 1: satu get per tab per RT — yang dilakukan repo.ts sekarang.
let n1 = 0;
const t1 = Date.now();
for (const rt of rts) {
	for (const tab of ["keluarga", "warga"]) {
		await sheets.spreadsheets.values.get({
			spreadsheetId: rt.sheet,
			range: tab,
		});
		n1++;
	}
}
const ms1 = Date.now() - t1;

// Cara 2: batchGet — semua tab satu RT dalam SATU panggilan.
let n2 = 0;
const t2 = Date.now();
const hasil = [];
await Promise.all(
	rts.map(async (rt) => {
		const res = await sheets.spreadsheets.values.batchGet({
			spreadsheetId: rt.sheet,
			ranges: ["keluarga", "warga"],
		});
		n2++;
		const [kel, war] = res.data.valueRanges.map((v) => (v.values ?? []).length);
		hasil.push({
			rt: rt.id,
			keluarga: Math.max(0, kel - 1),
			warga: Math.max(0, war - 1),
		});
	}),
);
const ms2 = Date.now() - t2;

console.log(`RT di registry: ${rts.length}`);
console.log(`cara sekarang (get per tab, seri) : ${n1} panggilan, ${ms1} ms`);
console.log(`batchGet + Promise.all (paralel)  : ${n2} panggilan, ${ms2} ms`);
console.log("hasil:", JSON.stringify(hasil));

const perRt1 = n1 / rts.length;
const perRt2 = n2 / rts.length;
console.log(`\nbiaya per RT: sekarang ${perRt1} baca, batchGet ${perRt2} baca`);
console.log(
	`kuota 60 baca/menit/user → mentok di ${Math.floor(60 / perRt1)} RT (sekarang) / ${Math.floor(60 / perRt2)} RT (batchGet)`,
);
