import { sheetsClient } from "@/lib/sheets/client";
import { denganRetryKuota } from "@/lib/sheets/retry-sheets";
import { registrySpreadsheetId } from "@/lib/tenant/registry";

/**
 * App branding (name + logo URL), stored in the registry `pengaturan` tab
 * as key/value — same store as AI settings (§ settings.ts). Global, not
 * per-RT: one app name for the whole deployment, owned by superadmin.
 *
 * - app_name      → nama aplikasi (default "Dayamekar")
 * - app_tagline   → subjudul kecil di bawah nama (default "Layanan Wargi Daya Mekar")
 * - app_logo_url  → URL gambar logo; kosong = /logo.png bawaan
 *
 * Logo URL must be same-origin (/uploads/...) — remote URLs dinolak agar
 * next/image tidak jadi proxy konten arbitrer (abuse vector).
 */

const TAB = "pengaturan";

export type Branding = {
	name: string;
	tagline: string;
	logoUrl: string; // "" = default /logo.png
};

const DEFAULTS: Branding = {
	name: "Dayamekar",
	tagline: "Layanan Wargi Daya Mekar",
	logoUrl: "",
};

export async function getBranding(): Promise<Branding> {
	try {
		// Jalur baca KETIGA (selain repo.readGrid dan registry.readRegistry).
		// Tanpa retry, kuota habis membuat /profil gagal render sepenuhnya —
		// halaman mati, bukan sekadar kembali ke branding bawaan.
		const res = await denganRetryKuota(async () =>
			sheetsClient().spreadsheets.values.get({
				spreadsheetId: registrySpreadsheetId(),
				range: TAB,
				valueRenderOption: "UNFORMATTED_VALUE",
			}),
		);
		const rows = (res.data.values as string[][]) ?? [];
		const map = new Map<string, string>();
		for (const r of rows.slice(1)) {
			if (r[0]) map.set(String(r[0]), r[1] != null ? String(r[1]) : "");
		}
		return {
			name: map.get("app_name")?.trim() || DEFAULTS.name,
			tagline: map.get("app_tagline")?.trim() || DEFAULTS.tagline,
			logoUrl: map.get("app_logo_url")?.trim() || "",
		};
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		console.error(`[getBranding] error=${msg}`);
		return DEFAULTS;
	}
}

/** Logo URL validation: empty (default) or same-origin path under /uploads/. */
export function validateLogoUrl(url: string): string | null {
	if (!url) return null; // reset to default
	try {
		const u = new URL(url, "http://internal");
		if (u.origin !== "http://internal" || !u.pathname.startsWith("/uploads/")) {
			return "URL logo harus path internal yang diawali /uploads/.";
		}
		if (!/\.(png|jpe?g|webp|svg)$/i.test(u.pathname)) {
			return "Logo harus berkas gambar (.png/.jpg/.webp/.svg).";
		}
		return null;
	} catch {
		return "URL logo tidak valid.";
	}
}

export async function saveBranding(
	patch: Partial<Branding>,
): Promise<Branding> {
	const pairs: Array<[string, string]> = [];
	if (patch.name !== undefined) pairs.push(["app_name", patch.name.trim()]);
	if (patch.tagline !== undefined)
		pairs.push(["app_tagline", patch.tagline.trim()]);
	if (patch.logoUrl !== undefined)
		pairs.push(["app_logo_url", patch.logoUrl.trim()]);

	if (pairs.length > 0) {
		const sheets = sheetsClient();
		const id = registrySpreadsheetId();
		const rows =
			(
				await sheets.spreadsheets.values
					.get({ spreadsheetId: id, range: TAB })
					.catch(() => null)
			)?.data.values ?? [];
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
	return getBranding();
}
