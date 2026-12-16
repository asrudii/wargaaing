import { redirect } from "next/navigation";
import { RtManager } from "@/components/settings/rt-manager";
import { auth } from "@/lib/auth";

/**
 * Manajemen RT (PRD Role RW §10 Fase 4).
 *
 * Superadmin: tambah/edit/nonaktifkan. Pengurus RW: daftar RT di wilayahnya,
 * READ-ONLY — `RtManager` menyembunyikan seluruh kontrol mutasi dan server
 * (`/api/v1/rt`) menolak POST/PATCH-nya.
 */
export default async function RtPage() {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	const role = session.user.role;
	if (role !== "superadmin" && role !== "rw") redirect("/dashboard");
	if (session.user.status !== "aktif") redirect("/dashboard");

	const lihatSaja = role === "rw";

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">Manajemen RT</h1>
				<p className="text-muted-foreground text-sm">
					{lihatSaja
						? "Daftar RT di wilayah RW kamu. Halaman ini hanya untuk melihat — menambah, mengubah, dan menonaktifkan RT tetap di pengelola aplikasi."
						: "Tambah RT baru, ganti nama, atau nonaktifkan. RT nonaktif hilang dari semua dropdown — datanya tetap aman."}
				</p>
			</div>
			<RtManager lihatSaja={lihatSaja} />
		</div>
	);
}
