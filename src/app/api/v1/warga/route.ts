import { daftarPenduduk } from "@/lib/api/register-penduduk";
import { filterWarga } from "@/lib/services/filter-warga";

export const runtime = "nodejs";

export async function GET(req: Request) {
	return daftarPenduduk(req, "warga", filterWarga);
}
