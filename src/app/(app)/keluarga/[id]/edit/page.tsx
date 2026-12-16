import { redirect } from "next/navigation";
import { KeluargaEditForm } from "@/components/forms/keluarga-edit-form";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { auth } from "@/lib/auth";

export default async function KeluargaEditPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	const { id } = await params;

	return (
		<div className="space-y-6">
			<div className="space-y-3">
				<TombolKembali href={`/keluarga/${id}`} label="Kembali ke Detail KK" />
				<div>
					<h1 className="font-semibold text-2xl">Edit KK</h1>
					<p className="text-muted-foreground text-sm">
						Ubah data keluarga. Perubahan tersimpan langsung.
					</p>
				</div>
			</div>
			<KeluargaEditForm id={id} />
		</div>
	);
}
