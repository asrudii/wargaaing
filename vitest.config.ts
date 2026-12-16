import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Resolve the "@/..." path alias (mirrors tsconfig paths) for tests.
export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	test: {
		// Vitest TIDAK memuat .env sendiri (berbeda dari `next dev`/`next start`).
		// Akibatnya tes yang menyentuh registry tenant (butuh SPREADSHEET_ID)
		// gagal dengan "Missing required env var" — padahal produksi punya
		// nilainya. Itu membuat tes berbohong: tampak kode rusak, padahal env.
		setupFiles: ["./vitest.setup.ts"],
	},
});
