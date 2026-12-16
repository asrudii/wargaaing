import { type NextRequest, NextResponse } from "next/server";
import {
	extractJsonObject,
	extractMessageContent,
	parseOpenAiResponse,
} from "@/lib/ai/parse";
import { auth } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getEffectiveAiSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Anonim: 5 scan / 10 menit per IP. Kredit AI milik superadmin, bukan publik. */
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60_000;

/**
 * POST /api/v1/scan-kk
 * Body: { imageBase64: string (data URL) }
 * Sends a Kartu Keluarga photo to a vision model and returns extracted
 * fields shaped for the KeluargaForm. NOT persisted — user reviews first.
 *
 * Auth: open to any signed-in user AND the public daftar-kk form. The AI
 * provider is resolved per-user (their own config) falling back to the
 * superadmin default; public callers always use the default (§7.3).
 *
 * No tenant context needed: this route does not persist anything, and AI
 * config is global (registry spreadsheet, not per-RT). Wrapping it in
 * publicRoute would force ?rt= and 422 on anonymous callers for no benefit
 * — the route works fine without a tenant. See settings.ts for why AI
 * config is always read from the registry, not the active tenant.
 *
 * Privacy: the image is forwarded to a third-party model. Use dummy KK for
 * testing; real warga data only with consent.
 */
const SYSTEM_PROMPT = `Kamu asisten ekstraksi data Kartu Keluarga (KK) Indonesia.
Baca gambar KK dan keluarkan HANYA objek JSON valid (tanpa markdown, tanpa penjelasan) dengan bentuk:
{
  "no_kk": "16 digit",
  "alamat": "jalan/dusun",
  "blok_gang": "",
  "anggota": [
    {
      "nik": "16 digit",
      "nama_lengkap": "",
      "jenis_kelamin": "Laki-laki|Perempuan",
      "tempat_lahir": "",
      "tanggal_lahir": "YYYY-MM-DD",
      "agama": "Islam|Kristen|Katolik|Hindu|Buddha|Konghucu|Kepercayaan",
      "pendidikan_terakhir": "Tidak/Belum Sekolah|Belum Tamat SD/Sederajat|Tamat SD/Sederajat|SLTP/Sederajat|SLTA/Sederajat|Diploma I/II|Akademi/Diploma III/S. Muda|Diploma IV/Strata I|Strata II|Strata III",
      "jenis_pekerjaan": "",
      "golongan_darah": "A|B|AB|O|A+|A-|B+|B-|AB+|AB-|O+|O-|Tidak Tahu",
      "status_perkawinan": "Belum Kawin|Kawin Tercatat|Kawin Belum Tercatat|Cerai Hidup|Cerai Mati",
      "status_hubungan_dalam_keluarga": "Kepala Keluarga|Suami|Istri|Anak|Menantu|Cucu|Orangtua|Mertua|Famili Lain|Pembantu|Lainnya",
      "kewarganegaraan": "WNI|WNA",
      "nama_ayah": "",
      "nama_ibu": ""
    }
  ]
}
Aturan:
- Ekstrak SEMUA kolom yang ada di KK: pendidikan, pekerjaan, golongan darah, agama, status perkawinan JUGA diisi bila terlihat.
- Cocokkan nilai ke pilihan enum di atas PERSIS (mis. KK tulis "KAWIN" -> "Kawin Tercatat"; "DIPLOMA IV/STRATA I" -> "Diploma IV/Strata I"; golongan darah "-" atau kosong -> "Tidak Tahu").
- Field tidak terbaca: isi string kosong "". JANGAN mengarang.
- tanggal_lahir WAJIB format YYYY-MM-DD (KK biasanya DD-MM-YYYY, konversikan).
- Semua nilai berupa string. Urutkan anggota sesuai baris di KK (kepala keluarga pertama).`;

export async function POST(req: NextRequest) {
	// Open to signed-in users and the public form. Provider is resolved by
	// caller identity — a session email uses their own config, else default.
	const session = await auth();

	// Pemanggil anonim memakai kredit AI milik superadmin, jadi pintunya
	// dibatasi. Yang sudah masuk tidak dibatasi: akunnya lewat approval
	// Ketua RT dan penyalahgunaan punya nama.
	if (!session?.user?.email) {
		const rl = rateLimit(
			`scan-kk:${clientIp(req)}`,
			RATE_LIMIT,
			RATE_WINDOW_MS,
		);
		if (!rl.ok) {
			return NextResponse.json(
				{
					error:
						"Terlalu banyak percobaan scan. Coba lagi beberapa menit lagi.",
				},
				{ status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
			);
		}
	}

	// AI config is global (registry spreadsheet), no tenant context needed.
	const { baseUrl, apiKey, model } = await getEffectiveAiSettings(
		session?.user?.email,
	);
	if (!baseUrl || !apiKey) {
		return NextResponse.json(
			{ error: "Fitur AI belum dikonfigurasi. Hubungi pengurus." },
			{ status: 400 },
		);
	}

	let imageBase64: unknown;
	try {
		({ imageBase64 } = await req.json());
	} catch {
		return NextResponse.json({ error: "Body tidak valid." }, { status: 400 });
	}
	if (typeof imageBase64 !== "string" || !imageBase64.startsWith("data:")) {
		return NextResponse.json(
			{ error: "Gambar tidak ada atau bukan data URL." },
			{ status: 400 },
		);
	}
	// Cap ~8MB base64 to keep the upstream request sane.
	if (imageBase64.length > 8_000_000) {
		return NextResponse.json(
			{ error: "Gambar terlalu besar (maks ~6MB). Kompres dulu." },
			{ status: 413 },
		);
	}

	let aiRes: Response;
	try {
		aiRes = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model,
				messages: [
					{ role: "system", content: SYSTEM_PROMPT },
					{
						role: "user",
						content: [
							{
								type: "text",
								text: "Ekstrak data Kartu Keluarga ini jadi JSON.",
							},
							{ type: "image_url", image_url: { url: imageBase64 } },
						],
					},
				],
				temperature: 0,
				max_tokens: 4096,
				response_format: { type: "json_object" },
			}),
		});
	} catch (e) {
		const msg = e instanceof Error ? e.message : "gagal menghubungi AI";
		return NextResponse.json(
			{ error: `Koneksi AI gagal: ${msg}` },
			{ status: 502 },
		);
	}

	if (!aiRes.ok) {
		const errText = await aiRes.text();
		return NextResponse.json(
			{ error: `AI error (${aiRes.status}): ${errText.slice(0, 300)}` },
			{ status: 502 },
		);
	}

	let parsed: Record<string, unknown>;
	try {
		const content = extractMessageContent(
			parseOpenAiResponse(await aiRes.text()),
		);
		parsed = extractJsonObject(content) as Record<string, unknown>;
	} catch (e) {
		const msg = e instanceof Error ? e.message : "tak terbaca";
		return NextResponse.json(
			{ error: `Hasil AI tidak bisa diparse: ${msg}` },
			{ status: 422 },
		);
	}

	return NextResponse.json({ data: parsed });
}
