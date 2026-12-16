import { NextResponse } from "next/server";
import { z } from "zod";
import { extractMessageContent, parseOpenAiResponse } from "@/lib/ai/parse";
import { auth } from "@/lib/auth";
import { getEffectiveAiSettings } from "@/lib/settings";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
	baseUrl: z.string().optional(),
	model: z.string().optional(),
	apiKey: z.string().optional(),
});

/** POST — ping the provider with a tiny completion to verify creds/model. */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json(
			{ ok: false, error: "Tidak masuk." },
			{ status: 401 },
		);
	}

	return withSessionTenant(req, async () => {
		const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
		// Fill gaps from the caller's effective config.
		const saved = await getEffectiveAiSettings(session.user.email);
		const baseUrl = (parsed.success && parsed.data.baseUrl) || saved.baseUrl;
		const model = (parsed.success && parsed.data.model) || saved.model;
		const apiKey = (parsed.success && parsed.data.apiKey) || saved.apiKey;

		if (!baseUrl || !apiKey) {
			return NextResponse.json({
				ok: false,
				error: "Base URL / API key kosong.",
			});
		}

		const t0 = Date.now();
		try {
			const res = await fetch(
				`${baseUrl.replace(/\/$/, "")}/chat/completions`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Authorization: `Bearer ${apiKey}`,
					},
					body: JSON.stringify({
						model,
						messages: [{ role: "user", content: "ping" }],
						max_tokens: 5,
					}),
				},
			);
			if (!res.ok) {
				const txt = await res.text();
				return NextResponse.json({
					ok: false,
					error: `HTTP ${res.status}: ${txt.slice(0, 200)}`,
				});
			}
			extractMessageContent(parseOpenAiResponse(await res.text()));
			return NextResponse.json({ ok: true, model, latencyMs: Date.now() - t0 });
		} catch (e) {
			return NextResponse.json({
				ok: false,
				error: e instanceof Error ? e.message : "Koneksi gagal.",
			});
		}
	}); // end withSessionTenant
}
