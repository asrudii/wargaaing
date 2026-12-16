import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { bolehFiturWarga } from "@/lib/auth/roles";
import {
	getDefaultAiSettings,
	getUserAiSettings,
	saveAiSettings,
	saveUserAiSettings,
} from "@/lib/settings";
import { withSessionTenant } from "@/lib/tenant/resolve";

export const runtime = "nodejs";

/**
 * AI provider settings, two scopes via ?scope=:
 *  - scope=default (superadmin only): the org-wide default provider.
 *  - scope=user (default; any signed-in user): the caller's own provider.
 * The API key is never returned — only `hasApiKey`.
 */

function scopeOf(req: Request): "default" | "user" {
	const s = new URL(req.url).searchParams.get("scope");
	return s === "default" ? "default" : "user";
}

export async function GET(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json({ error: "Tidak masuk." }, { status: 401 });
	}
	const scope = scopeOf(req);
	if (scope === "default" && session.user.role !== "superadmin") {
		return NextResponse.json({ error: "Khusus superadmin." }, { status: 403 });
	}
	// `rw` aktif tanpa id_rt: `withSessionTenant` di bawah melempar (500).
	// Pengaturan AI ini per-akun di RT-nya; pengurus RW tak punya RT.
	if (!bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ error: "Fitur ini tidak untuk peranmu." },
			{ status: 403 },
		);
	}
	return withSessionTenant(req, async () => {
		const s =
			scope === "default"
				? await getDefaultAiSettings()
				: await getUserAiSettings(session.user.email);
		return NextResponse.json({
			baseUrl: s.baseUrl,
			model: s.model,
			hasApiKey: s.apiKey.length > 0,
		});
	});
}

const bodySchema = z.object({
	baseUrl: z.string().url("Base URL tidak valid").or(z.literal("")).optional(),
	model: z.string().optional(),
	apiKey: z.string().optional(),
});

/** POST to upsert settings for the chosen scope. Empty apiKey = keep existing. */
export async function POST(req: Request) {
	const session = await auth();
	if (!session?.user) {
		return NextResponse.json({ error: "Tidak masuk." }, { status: 401 });
	}
	const scope = scopeOf(req);
	if (scope === "default" && session.user.role !== "superadmin") {
		return NextResponse.json({ error: "Khusus superadmin." }, { status: 403 });
	}
	// `rw` aktif tanpa id_rt: `withSessionTenant` di bawah melempar (500).
	// Pengaturan AI ini per-akun di RT-nya; pengurus RW tak punya RT.
	if (!bolehFiturWarga(session.user.role)) {
		return NextResponse.json(
			{ error: "Fitur ini tidak untuk peranmu." },
			{ status: 403 },
		);
	}

	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{ error: parsed.error.issues[0]?.message ?? "Body tidak valid." },
			{ status: 400 },
		);
	}

	return withSessionTenant(req, async () => {
		if (scope === "default") {
			await saveAiSettings(parsed.data);
		} else {
			await saveUserAiSettings(session.user.email, parsed.data);
		}
		return NextResponse.json({ ok: true });
	});
}
