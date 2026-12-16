/**
 * Klien penyimpanan objek S3-compatible (Backblaze B2).
 *
 * Kenapa `fetch` + tanda tangan sendiri, bukan `@aws-sdk/client-s3`:
 * yang dibutuhkan cuma 3 operasi (PUT objek, GET objek, DELETE objek), dan
 * menandatangani SigV4 satu berkas lebih murah daripada menarik SDK AWS
 * (puluhan MB) ke bundle fungsi Vercel — di proyek ini `googleapis` sudah
 * memakan 209 MB dari batas 250 MB (§3.7 PRD Data-Warga). `ponytail:` naik ke
 * SDK kalau nanti butuh multipart upload / presigned URL untuk unggah langsung
 * dari browser.
 *
 * Penyedia: Backblaze B2 (keputusan Udi 2026-09-20). R2 ditinggalkan karena
 * aktivasi R2 mensyaratkan metode pembayaran, sedangkan B2 tidak
 * ("No credit card required") dan sama-sama 10 GB gratis.
 *
 * Endpoint B2 memakai PATH STYLE (`/<bucket>/<key>`), bukan virtual-host —
 * sama seperti yang sudah ditulis, jadi pindah penyedia = ganti 2 env saja.
 * Jangan pakai `https://<bucket>.<endpoint>` : sertifikat wildcard B2 tidak
 * mencakup nama bucket untuk sebagian region.
 *
 * Kredensial TIDAK pernah menyentuh klien: semua operasi lewat route server.
 * Objek selalu privat; akses hanya via route ber-guard.
 */

const SERVICE = "s3";

/**
 * Env penyimpanan opsional: kalau kosong, fitur dokumen mati (bukan 500 saat
 * boot). Kunci & region dibaca dari env supaya pindah penyedia tidak perlu ubah
 * kode — hanya nilai env.
 */
export function simpanSiap(): boolean {
	return !!(
		process.env.SIMPAN_ENDPOINT?.trim() &&
		process.env.SIMPAN_REGION?.trim() &&
		process.env.SIMPAN_KEY_ID?.trim() &&
		process.env.SIMPAN_KEY_SECRET?.trim() &&
		process.env.SIMPAN_BUCKET?.trim()
	);
}

function cfg() {
	const endpoint = process.env.SIMPAN_ENDPOINT?.trim();
	const region = process.env.SIMPAN_REGION?.trim();
	const keyId = process.env.SIMPAN_KEY_ID?.trim();
	const keySecret = process.env.SIMPAN_KEY_SECRET?.trim();
	const bucket = process.env.SIMPAN_BUCKET?.trim();
	if (!endpoint || !region || !keyId || !keySecret || !bucket) {
		throw new Error(
			"Penyimpanan objek belum dikonfigurasi (SIMPAN_ENDPOINT/SIMPAN_REGION/SIMPAN_KEY_ID/SIMPAN_KEY_SECRET/SIMPAN_BUCKET)",
		);
	}
	// Terima endpoint dengan atau tanpa skema; buang garis miring di ujung.
	const host = endpoint.replace(/^https?:\/\//, "").replace(/\/+$/, "");
	return { host, region, keyId, keySecret, bucket };
}

const hex = (buf: ArrayBuffer): string =>
	[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sha256Hex(data: Uint8Array | string): Promise<string> {
	const bytes =
		typeof data === "string" ? new TextEncoder().encode(data) : data;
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
	return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
}

/**
 * Tanda tangan SigV4 untuk satu permintaan.
 *
 * `payloadHash` dihitung dari isi yang SEBENARNYA dikirim (bukan UNSIGNED-
 * PAYLOAD) supaya penyimpanan bisa menolak isi yang diubah di tengah jalan.
 */
async function tandaTangan(
	method: string,
	path: string,
	headers: Record<string, string>,
	payloadHash: string,
): Promise<Record<string, string>> {
	const { region, keyId, keySecret } = cfg();
	const now = new Date();
	const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
	const dateStamp = amzDate.slice(0, 8);

	// Header yang ditandatangani: host + x-amz-* + content-type (kalau ada).
	const untukTanda: Record<string, string> = {
		host: headers.host,
		"x-amz-content-sha256": payloadHash,
		"x-amz-date": amzDate,
		...Object.fromEntries(
			Object.entries(headers)
				.filter(([k]) => k.toLowerCase() === "content-type")
				.map(([k, v]) => [k.toLowerCase(), v.trim()]),
		),
	};
	const namaHeader = Object.keys(untukTanda).sort();
	const headerKanON = namaHeader.map((k) => `${k}:${untukTanda[k]}\n`).join("");
	const headerTertanda = namaHeader.join(";");

	const canonicalRequest = [
		method,
		path,
		"", // query kosong — semua operasi di sini tanpa parameter
		headerKanON,
		headerTertanda,
		payloadHash,
	].join("\n");

	const scope = `${dateStamp}/${region}/${SERVICE}/aws4_request`;
	const stringToSign = [
		"AWS4-HMAC-SHA256",
		amzDate,
		scope,
		await sha256Hex(canonicalRequest),
	].join("\n");

	const kDate = await hmac(
		new TextEncoder().encode(`AWS4${keySecret}`),
		dateStamp,
	);
	const kRegion = await hmac(kDate, region);
	const kService = await hmac(kRegion, SERVICE);
	const kSigning = await hmac(kService, "aws4_request");
	const signature = hex(await hmac(kSigning, stringToSign));

	return {
		...untukTanda,
		authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${headerTertanda}, Signature=${signature}`,
	};
}

function endpoint(path: string): {
	url: string;
	host: string;
	canonicalPath: string;
} {
	const { host, bucket } = cfg();
	// Path style: /<bucket>/<key>. Kunci di-encode per segmen (bukan seluruh
	// path) supaya garis miring pemisah tetap utuh.
	const canonicalPath = `/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
	return { url: `https://${host}${canonicalPath}`, host, canonicalPath };
}

async function minta(
	method: string,
	kunci: string,
	isi?: Uint8Array,
	contentType?: string,
): Promise<Response> {
	const { url, host, canonicalPath } = endpoint(kunci);
	const payloadHash = await sha256Hex(isi ?? new Uint8Array());
	const headers: Record<string, string> = { host };
	if (contentType) headers["content-type"] = contentType;

	const signed = await tandaTangan(method, canonicalPath, headers, payloadHash);
	return fetch(url, {
		method,
		headers: signed,
		body: isi ? (isi as unknown as BodyInit) : undefined,
		// Cache Next jangan menyentuh objek privat.
		cache: "no-store",
	});
}

/** Simpan objek. Melempar kalau penyimpanan menolak — pemanggil yang memutuskan. */
export async function simpanPut(
	kunci: string,
	isi: Uint8Array,
	contentType: string,
): Promise<void> {
	const res = await minta("PUT", kunci, isi, contentType);
	if (!res.ok) {
		throw new Error(
			`SIMPAN PUT gagal: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`,
		);
	}
}

/** Ambil objek. null = tidak ada (bukan error). */
export async function simpanGet(kunci: string): Promise<Uint8Array | null> {
	const res = await minta("GET", kunci);
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`SIMPAN GET gagal: HTTP ${res.status}`);
	return new Uint8Array(await res.arrayBuffer());
}

/** Hapus objek. Idempoten — menghapus yang sudah tidak ada bukan error. */
export async function simpanDelete(kunci: string): Promise<void> {
	const res = await minta("DELETE", kunci);
	if (!res.ok && res.status !== 404) {
		throw new Error(`SIMPAN DELETE gagal: HTTP ${res.status}`);
	}
}

/**
 * Kunci objek: `<id_rt>/<id_dokumen>.<ext>`.
 *
 * Sengaja TIDAK memakai nama asli berkas: nama asli bisa mengandung karakter
 * aneh, bisa bentrok, dan bisa membocorkan judul dokumen internal lewat path.
 * `id_rt` di depan supaya pembersihan per-RT mudah.
 */
export function kunciObjek(
	idRt: string,
	idDokumen: string,
	ext: string,
): string {
	return `${idRt}/${idDokumen}.${ext}`;
}
