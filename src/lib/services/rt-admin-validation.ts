/** Pola ID RT — dipakai service rt-admin & dites langsung. */
export function tambahRtSchemaLike(idRt: string): boolean {
	return /^[a-z0-9_-]{1,10}$/.test(idRt);
}
