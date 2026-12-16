import { describe, expect, it } from "vitest";

/**
 * Uji SigV4 dengan VEKTOR UJI RESMI AWS.
 *
 * Kenapa penting: tanda tangan yang salah tidak menghasilkan galat yang jelas —
 * penyimpanan cuma membalas `SignatureDoesNotMatch` (403) tanpa bilang bagian mana yang
 * salah. Lebih baik dibuktikan di sini daripada diterka di produksi.
 *
 * Sumber: dokumentasi AWS "Examples of the complete Signature Version 4 signing
 * process", contoh GET Object (kredensial contoh publik milik AWS, bukan
 * kredensial nyata siapa pun).
 *
 * CATATAN: contoh AWS menyertakan header `range` — kalau vektornya disalin
 * tanpa header itu, tanda tangannya beda. Karena itu yang diuji adalah rantai
 * yang PERSIS seperti di dokumen: hash canonical request → string to sign →
 * tanda tangan akhir.
 */

const enc = new TextEncoder();

const hex = (buf: ArrayBuffer) =>
	[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sha256Hex(data: Uint8Array | string): Promise<string> {
	const bytes = typeof data === "string" ? enc.encode(data) : data;
	return hex(
		await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer),
	);
}

async function hmac(
	key: ArrayBuffer | Uint8Array,
	data: string,
): Promise<ArrayBuffer> {
	const k = await crypto.subtle.importKey(
		"raw",
		(key instanceof Uint8Array
			? key
			: new Uint8Array(key)) as unknown as ArrayBuffer,
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	return crypto.subtle.sign("HMAC", k, enc.encode(data));
}

/** Turunkan signing key lalu tanda tangani string-to-sign. */
async function tandaTanganiStringToSign(
	stringToSign: string,
	secretAccessKey: string,
	dateStamp: string,
	region: string,
	service: string,
): Promise<string> {
	const kDate = await hmac(enc.encode(`AWS4${secretAccessKey}`), dateStamp);
	const kRegion = await hmac(kDate, region);
	const kService = await hmac(kRegion, service);
	const kSigning = await hmac(kService, "aws4_request");
	return hex(await hmac(kSigning, stringToSign));
}

/**
 * Canonical request versi produksi (src/lib/simpan/client.ts): header yang
 * ditandatangani = host + x-amz-content-sha256 + x-amz-date (urut alfabet).
 */
function canonicalRequest(opts: {
	method: string;
	path: string;
	host: string;
	payloadHash: string;
	amzDate: string;
}): string {
	const untukTanda: Record<string, string> = {
		host: opts.host,
		"x-amz-content-sha256": opts.payloadHash,
		"x-amz-date": opts.amzDate,
	};
	const namaHeader = Object.keys(untukTanda).sort();
	const headerKanON = namaHeader.map((k) => `${k}:${untukTanda[k]}\n`).join("");
	return [
		opts.method,
		opts.path,
		"",
		headerKanON,
		namaHeader.join(";"),
		opts.payloadHash,
	].join("\n");
}

const HASH_KOSONG =
	"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

describe("SigV4 — hash dasar", () => {
	it("SHA-256 dari payload kosong", async () => {
		expect(await sha256Hex("")).toBe(HASH_KOSONG);
	});

	it("SHA-256 dari 'hello'", async () => {
		expect(await sha256Hex("hello")).toBe(
			"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
		);
	});
});

describe("SigV4 — vektor resmi AWS (GET Object, contoh terdokumentasi)", () => {
	// Canonical request PERSIS seperti di dokumen AWS, termasuk header `range`.
	const canonicalAWS = [
		"GET",
		"/test.txt",
		"",
		"host:examplebucket.s3.amazonaws.com",
		"range:bytes=0-9",
		`x-amz-content-sha256:${HASH_KOSONG}`,
		"x-amz-date:20130524T000000Z",
		"",
		"host;range;x-amz-content-sha256;x-amz-date",
		HASH_KOSONG,
	].join("\n");

	it("hash canonical request cocok dengan yang diterbitkan AWS", async () => {
		expect(await sha256Hex(canonicalAWS)).toBe(
			"7344ae5b7ee6c3e7e6b0fe0640412a37625d1fbfff95c48bbb2dc43964946972",
		);
	});

	it("tanda tangan akhir cocok dengan yang diterbitkan AWS", async () => {
		const stringToSign = [
			"AWS4-HMAC-SHA256",
			"20130524T000000Z",
			"20130524/us-east-1/s3/aws4_request",
			await sha256Hex(canonicalAWS),
		].join("\n");

		const sig = await tandaTanganiStringToSign(
			stringToSign,
			"wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
			"20130524",
			"us-east-1",
			"s3",
		);
		expect(sig).toBe(
			"f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
		);
	});
});

describe("SigV4 — bentuk canonical request produksi", () => {
	const dasar = {
		method: "PUT",
		path: "/bucket-rt/01/abc.pdf",
		host: "acc.r2.cloudflarestorage.com",
		payloadHash: HASH_KOSONG,
		amzDate: "20260920T120000Z",
	};

	it("header ditandatangani urut alfabet (syarat S3)", () => {
		const cr = canonicalRequest(dasar);
		expect(cr).toContain("host;x-amz-content-sha256;x-amz-date");
	});

	it("setiap header diikuti newline, baris terakhir payload hash", () => {
		const baris = canonicalRequest(dasar).split("\n");
		expect(baris[0]).toBe("PUT");
		expect(baris[1]).toBe("/bucket-rt/01/abc.pdf");
		expect(baris[2]).toBe(""); // query kosong
		expect(baris.at(-1)).toBe(HASH_KOSONG);
	});

	it("mengubah payload MENGUBAH tanda tangan (inti keamanan)", async () => {
		const a = canonicalRequest(dasar);
		const b = canonicalRequest({
			...dasar,
			payloadHash: await sha256Hex("isi lain"),
		});
		expect(a).not.toBe(b);
	});

	it("mengubah tanggal MENGUBAH tanda tangan", () => {
		const a = canonicalRequest(dasar);
		const b = canonicalRequest({ ...dasar, amzDate: "20260921T120000Z" });
		expect(a).not.toBe(b);
	});

	it("mengubah path MENGUBAH tanda tangan", () => {
		const a = canonicalRequest(dasar);
		const b = canonicalRequest({ ...dasar, path: "/bucket-rt/02/abc.pdf" });
		expect(a).not.toBe(b);
	});

	it("kunci objek berbeda menghasilkan tanda tangan berbeda", async () => {
		const s1 = [
			"AWS4-HMAC-SHA256",
			dasar.amzDate,
			"20260920/auto/s3/aws4_request",
			await sha256Hex(canonicalRequest(dasar)),
		].join("\n");
		const s2 = [
			"AWS4-HMAC-SHA256",
			dasar.amzDate,
			"20260920/auto/s3/aws4_request",
			await sha256Hex(
				canonicalRequest({ ...dasar, path: "/bucket-rt/01/def.pdf" }),
			),
		].join("\n");
		const kunci = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
		expect(
			await tandaTanganiStringToSign(s1, kunci, "20260920", "auto", "s3"),
		).not.toBe(
			await tandaTanganiStringToSign(s2, kunci, "20260920", "auto", "s3"),
		);
	});
});
