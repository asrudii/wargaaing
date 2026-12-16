import { env } from "@/lib/config";
import { sheetsClient } from "@/lib/sheets/client";
import { denganRetryKuota } from "@/lib/sheets/retry-sheets";
import { registrySpreadsheetId } from "@/lib/tenant/registry";

/**
 * Runtime AI provider config, stored in the `pengaturan` tab as key/value.
 *
 * Two scopes share the tab:
 *  - DEFAULT (superadmin): keys `ai_base_url` / `ai_model` / `ai_api_key`.
 *    Used by everyone (and the public form) unless a user overrides it.
 *    Falls back to the env vars when unset.
 *  - PER-USER: keys `ai_user:<email>:base_url|model|api_key`. A user with a
 *    complete provider (base_url + api_key) uses it for their own scans; a
 *    partial/empty one falls back to the default.
 *
 * Server-side only. API keys live in the registry spreadsheet (the same
 * spreadsheet that holds the `rt` and `users` tabs) and are never returned
 * to the client — the settings APIs expose only `hasApiKey`.
 *
 * IMPORTANT: AI config is GLOBAL — one config for all RT, owned by the
 * superadmin. It is NOT per-RT. Both default and per-user scopes live in
 * the registry spreadsheet (registrySpreadsheetId()), never in per-RT
 * data spreadsheets. This was briefly changed to per-RT in 5ebdf24 and
 * reverted because it broke the public form (which has no tenant context).
 * Do not change this back to activeSpreadsheetId() — it will silently
 * break /daftar-kk for anonymous users.
 */

const TAB = "pengaturan";

const DEFAULT_KEYS = {
	baseUrl: "ai_base_url",
	model: "ai_model",
	apiKey: "ai_api_key",
} as const;

function userKeys(email: string) {
	const e = email.toLowerCase();
	return {
		baseUrl: `ai_user:${e}:base_url`,
		model: `ai_user:${e}:model`,
		apiKey: `ai_user:${e}:api_key`,
	};
}

export type AiSettings = { baseUrl: string; model: string; apiKey: string };
export type EffectiveAi = AiSettings & { source: "user" | "default" | "none" };

/**
 * The spreadsheet that holds the `pengaturan` tab. Always the registry
 * spreadsheet — AI config is global, not per-RT. See file-level comment.
 */
async function settingsSpreadsheetId(): Promise<string> {
	return registrySpreadsheetId();
}

/** Read the whole pengaturan tab as a key→value map (empty if tab missing). */
async function readMap(): Promise<Map<string, string>> {
	try {
		const id = await settingsSpreadsheetId();
		const res = await denganRetryKuota(async () =>
			sheetsClient().spreadsheets.values.get({
				spreadsheetId: id,
				range: TAB,
				valueRenderOption: "UNFORMATTED_VALUE",
				dateTimeRenderOption: "FORMATTED_STRING",
			}),
		);
		const rows = (res.data.values as string[][]) ?? [];
		const map = new Map<string, string>();
		for (const r of rows.slice(1)) {
			if (r[0]) map.set(String(r[0]), r[1] != null ? String(r[1]) : "");
		}
		return map;
	} catch (e) {
		// Log server-side with spreadsheet id + error message so failures
		// (permissions, wrong sheet, tab missing) are traceable in Vercel
		// logs. Do NOT re-throw — callers expect an empty Map and fall back
		// to the "not configured" message, which is safe for public routes.
		const id = await settingsSpreadsheetId().catch(() => "?");
		const msg = e instanceof Error ? e.message : String(e);
		console.error(`[readMap] spreadsheet=${id} error=${msg}`);
		return new Map();
	}
}

/** Default AI config: sheet value first, else env default. */
export async function getDefaultAiSettings(): Promise<AiSettings> {
	const map = await readMap();
	return {
		baseUrl: map.get(DEFAULT_KEYS.baseUrl) || env.aiBaseUrl() || "",
		model: map.get(DEFAULT_KEYS.model) || env.aiVisionModel() || "",
		apiKey: map.get(DEFAULT_KEYS.apiKey) || env.aiApiKey() || "",
	};
}

/** Back-compat alias — existing callers used getAiSettings for the default. */
export const getAiSettings = getDefaultAiSettings;

/** A user's own AI config (all fields may be empty). */
export async function getUserAiSettings(email: string): Promise<AiSettings> {
	const map = await readMap();
	const k = userKeys(email);
	return {
		baseUrl: map.get(k.baseUrl) || "",
		model: map.get(k.model) || "",
		apiKey: map.get(k.apiKey) || "",
	};
}

/**
 * Config actually used for a scan. A user with a complete provider
 * (base_url + api_key) wins; otherwise the default; otherwise nothing.
 * Public callers (no email) always get the default.
 */
export async function getEffectiveAiSettings(
	email?: string | null,
): Promise<EffectiveAi> {
	if (email) {
		const u = await getUserAiSettings(email);
		if (u.baseUrl && u.apiKey) {
			const def = await getDefaultAiSettings();
			return {
				baseUrl: u.baseUrl,
				model: u.model || def.model,
				apiKey: u.apiKey,
				source: "user",
			};
		}
	}
	const def = await getDefaultAiSettings();
	if (def.baseUrl && def.apiKey) return { ...def, source: "default" };
	return { baseUrl: "", model: "", apiKey: "", source: "none" };
}

/** Upsert arbitrary key/value pairs into the `pengaturan` tab (RAW). */
async function upsertKV(pairs: Array<[string, string]>): Promise<void> {
	if (pairs.length === 0) return;
	const sheets = sheetsClient();
	const id = await settingsSpreadsheetId();

	// Ensure the tab + header exist (idempotent).
	const grid =
		(
			await sheets.spreadsheets.values
				.get({ spreadsheetId: id, range: TAB })
				.catch(() => null)
		)?.data.values ?? null;

	if (grid === null) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: id,
			requestBody: {
				requests: [{ addSheet: { properties: { title: TAB } } }],
			},
		});
		await sheets.spreadsheets.values.update({
			spreadsheetId: id,
			range: `${TAB}!A1`,
			valueInputOption: "RAW",
			requestBody: { values: [["key", "value"]] },
		});
	}

	const rows =
		(await sheets.spreadsheets.values.get({ spreadsheetId: id, range: TAB }))
			.data.values ?? [];
	const keyToRow = new Map<string, number>();
	rows.slice(1).forEach((r, i) => {
		if (r[0]) keyToRow.set(String(r[0]), i + 2);
	});

	for (const [key, value] of pairs) {
		const rowNum = keyToRow.get(key);
		if (rowNum) {
			await sheets.spreadsheets.values.update({
				spreadsheetId: id,
				range: `${TAB}!A${rowNum}`,
				valueInputOption: "RAW",
				requestBody: { values: [[key, value]] },
			});
		} else {
			await sheets.spreadsheets.values.append({
				spreadsheetId: id,
				range: TAB,
				valueInputOption: "RAW",
				insertDataOption: "INSERT_ROWS",
				requestBody: { values: [[key, value]] },
			});
		}
	}
}

/** Build the upsert list for one scope. Empty apiKey = keep existing. */
function toPairs(
	keys: { baseUrl: string; model: string; apiKey: string },
	patch: Partial<AiSettings>,
): Array<[string, string]> {
	const out: Array<[string, string]> = [];
	if (patch.baseUrl !== undefined) out.push([keys.baseUrl, patch.baseUrl]);
	if (patch.model !== undefined) out.push([keys.model, patch.model]);
	if (patch.apiKey !== undefined && patch.apiKey !== "") {
		out.push([keys.apiKey, patch.apiKey]);
	}
	return out;
}

/** Upsert the DEFAULT AI config (superadmin). */
export async function saveAiSettings(
	patch: Partial<AiSettings>,
): Promise<void> {
	await upsertKV(toPairs(DEFAULT_KEYS, patch));
}

/** Upsert a user's OWN AI config. */
export async function saveUserAiSettings(
	email: string,
	patch: Partial<AiSettings>,
): Promise<void> {
	await upsertKV(toPairs(userKeys(email), patch));
}
