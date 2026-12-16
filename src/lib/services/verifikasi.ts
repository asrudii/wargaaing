import { invalidate } from "@/lib/cache";
import { canTransition, STATUS, type Status } from "@/lib/services/status";
import { getAll, updateBy } from "@/lib/sheets/repo";

/**
 * Verification transitions on a KK (§7.1/§7.4). The KK row carries the
 * canonical status; its warga children are moved in lockstep so a directory
 * badge never disagrees with the queue.
 *
 * ponytail: warga children updated in a loop (one values.update each).
 * add when: a KK routinely exceeds ~10 members (won't) — batch then.
 */

export class InvalidTransitionError extends Error {}

async function setStatus(
	idKeluarga: string,
	next: Status,
	actorEmail: string,
	extra: Record<string, string> = {},
): Promise<void> {
	const now = new Date().toISOString();
	await updateBy(
		"keluarga",
		"id_keluarga",
		idKeluarga,
		{
			status_verifikasi: next,
			diperbarui_oleh: actorEmail,
			diperbarui_pada: now,
			...extra,
		},
		undefined,
	);

	const warga = (await getAll("warga")).filter(
		(w) => w.id_keluarga === idKeluarga,
	);
	for (const w of warga) {
		await updateBy("warga", "id_warga", w.id_warga, {
			status_verifikasi: next,
			diperbarui_oleh: actorEmail,
			diperbarui_pada: now,
		});
	}

	invalidate("keluarga");
	invalidate("warga");
}

async function currentStatus(idKeluarga: string): Promise<string> {
	const kk = (await getAll("keluarga")).find(
		(r) => r.id_keluarga === idKeluarga,
	);
	if (!kk) throw new InvalidTransitionError("KK tidak ditemukan");
	return kk.status_verifikasi;
}

function guard(from: string, to: Status): void {
	if (!canTransition(from, to)) {
		throw new InvalidTransitionError(
			`Tidak bisa mengubah status dari "${from}" ke "${to}"`,
		);
	}
}

/** Warga submits a draft/perbaikan → MENUNGGU VERIFIKASI. */
export async function submit(
	idKeluarga: string,
	actorEmail: string,
): Promise<void> {
	guard(await currentStatus(idKeluarga), STATUS.MENUNGGU);
	await setStatus(idKeluarga, STATUS.MENUNGGU, actorEmail);
}

/** Pengurus approves → TERVERIFIKASI. */
export async function verifikasi(
	idKeluarga: string,
	actorEmail: string,
): Promise<void> {
	guard(await currentStatus(idKeluarga), STATUS.TERVERIFIKASI);
	const now = new Date().toISOString();
	await setStatus(idKeluarga, STATUS.TERVERIFIKASI, actorEmail, {
		diverifikasi_oleh: actorEmail,
		diverifikasi_pada: now,
		catatan_verifikasi: "",
	});
}

/** Pengurus requests changes → PERLU PERBAIKAN (reason required). */
export async function mintaPerbaikan(
	idKeluarga: string,
	catatan: string,
	actorEmail: string,
): Promise<void> {
	guard(await currentStatus(idKeluarga), STATUS.PERBAIKAN);
	await setStatus(idKeluarga, STATUS.PERBAIKAN, actorEmail, {
		catatan_verifikasi: catatan,
	});
}
