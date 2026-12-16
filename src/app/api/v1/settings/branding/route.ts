import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getBranding, saveBranding, validateLogoUrl } from "@/lib/branding";

export const runtime = "nodejs";

/**
 * App branding (name + tagline + logo URL). Global, superadmin-only writes.
 * Public GET: any visitor needs the name to render navbar/footer.
 */
export async function GET() {
	const data = await getBranding();
	return NextResponse.json({ data, error: null });
}

const bodySchema = z.object({
	name: z.string().min(1).max(40).optional(),
	tagline: z.string().max(80).optional(),
	logoUrl: z.string().max(500).optional(),
});

export async function PUT(req: Request) {
	const session = await auth();
	if (session?.user.role !== "superadmin") {
		return NextResponse.json(
			{ data: null, error: { code: "FORBIDDEN" } },
			{ status: 403 },
		);
	}
	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json(
			{
				data: null,
				error: { code: "VALIDATION", issues: parsed.error.issues },
			},
			{ status: 422 },
		);
	}
	const logoErr = validateLogoUrl(parsed.data.logoUrl ?? "");
	if (logoErr) {
		return NextResponse.json(
			{ data: null, error: { code: "VALIDATION", message: logoErr } },
			{ status: 422 },
		);
	}
	const data = await saveBranding(parsed.data);
	return NextResponse.json({ data, error: null });
}
