import { keluargaCreateSchema } from "@/lib/schemas/keluarga";

/** Wizard step indices, mirroring STEPS in keluarga-form. */
export const STEP_DATA_KELUARGA = 0;
export const STEP_ANGGOTA = 1;
export const STEP_REVIEW = 2;

/**
 * First wizard step whose required fields are still incomplete, or null when
 * everything needed to submit is present.
 *
 * Consent is excluded on purpose: it is answered on the Review step itself, so
 * an unchecked box must not drag the user back to step 0. The submit button
 * still requires it via the schema.
 *
 * Used for two things: clamping a resumed draft (never land on Review with
 * empty fields) and gating the submit button (the step-0/1 errors that block a
 * submit aren't visible from Review, so a plain handleSubmit fails silently).
 */
export function firstIncompleteStep(values: unknown): number | null {
	const parsed = keluargaCreateSchema.safeParse({
		...(values as Record<string, unknown>),
		consent_pdp: true,
	});
	if (parsed.success) return null;

	const roots = parsed.error.issues.map((i) => String(i.path[0] ?? ""));
	// Anything outside `anggota` belongs to the first step.
	return roots.some((r) => r !== "anggota") ? STEP_DATA_KELUARGA : STEP_ANGGOTA;
}
