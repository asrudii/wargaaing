import { describe, expect, it } from "vitest";

/**
 * Regression (repro CDP 11 Sep): refetch setelah ganti RT membawa ?rt=
 * satu langkah di belakang (RT dipilih 02 → XHR ?rt=01). Penyebab:
 * queryFn membaca getSelectedRt() async di dalam refetch yang dipicu
 * invalidateQueries, balapan dengan pembacaan cache. Fix: RT dari hook
 * useRt() (sinkron) masuk queryKey DAN URL.
 */
describe("rt-scoped query contract", () => {
	it("queryFn memakai rt dari hook, bukan getSelectedRt async", async () => {
		const fs = await import("node:fs/promises");
		const files = [
			"src/lib/queries/dashboard.ts",
			"src/lib/queries/keluarga.ts",
			"src/lib/queries/warga.ts",
			"src/lib/queries/surat.ts",
			"src/lib/queries/pengaduan.ts",
			"src/lib/queries/kas.ts",
			"src/lib/queries/dokumen.ts",
		];
		for (const f of files) {
			const src = await fs.readFile(f, "utf8");
			// setiap hook yang punya queryKey rt-scoped TIDAK boleh lagi
			// membaca getSelectedRt() di dalam queryFn list-nya.
			const keyAndFn = src.split("queryKey:").slice(1);
			for (const block of keyAndFn) {
				if (block.includes("getSelectedRt()")) {
					// mutasi (useMutation) boleh fallback; query list/detail tidak.
					const isMutation =
						block.includes("useMutation") || block.includes("mutationFn");
					if (!isMutation) {
						throw new Error(
							`${f}: queryFn masih baca getSelectedRt() — race ?rt= basi`,
						);
					}
				}
			}
		}
	});

	it("useRt() tersedia & RT disimpan di store zustand (bukan variabel modul)", async () => {
		const fs = await import("node:fs/promises");
		const src = await fs.readFile("src/lib/api/client.ts", "utf8");
		expect(src).toContain("export function useRt");
		// Sejak perbaikan kebocoran antar-akun, RT TIDAK lagi disimpan sebagai
		// variabel modul + subscriber manual. Nilainya ada di zustand store yang
		// mengenal akun pemiliknya, sehingga ganti akun otomatis membuang RT lama.
		expect(src).not.toContain("const rtSubs");
		expect(src).toContain("@/lib/tenant/rt-store");
		const store = await fs.readFile("src/lib/tenant/rt-store.ts", "utf8");
		expect(store).toContain("sinkronAkun");
	});
});
