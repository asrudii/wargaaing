import { google } from "googleapis";
import { env } from "@/lib/config";

/**
 * Shared Google auth (service account JWT) + Sheets/Drive clients.
 * Server-side only — the private key must never reach the browser.
 *
 * ponytail: single module-scope client, no connection pool.
 * add when: concurrent-request contention shows up (won't at RT scale).
 */

const SCOPES = [
	"https://www.googleapis.com/auth/spreadsheets",
	"https://www.googleapis.com/auth/drive.file",
];

let _authClient: ReturnType<typeof buildAuth> | null = null;

function buildAuth() {
	return new google.auth.JWT({
		email: env.serviceAccountEmail(),
		key: env.privateKey(),
		scopes: SCOPES,
	});
}

function auth() {
	if (!_authClient) _authClient = buildAuth();
	return _authClient;
}

export function sheetsClient() {
	return google.sheets({ version: "v4", auth: auth() });
}

export function driveClient() {
	return google.drive({ version: "v3", auth: auth() });
}

/**
 * Spreadsheet dari env — HANYA untuk skrip CLI (`scripts/init-sheet.ts`) yang
 * jalan di luar request. Kode aplikasi memakai activeSpreadsheetId() dari
 * lib/tenant/active, yang tahu RT mana yang sedang dilayani.
 */
export const envSpreadsheetId = (): string => env.spreadsheetId();
