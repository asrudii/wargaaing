import { redirect } from "next/navigation";
import { WargaEditForm } from "@/components/forms/warga-edit-form";
import { TombolKembali } from "@/components/shared/tombol-kembali";
import { auth } from "@/lib/auth";

export default async function WargaEditPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ dari?: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");

	const { id } = await params;
	const { dari } = await searchParams;
	const q = dari ? `?dari=${encodeURIComponent(dari)}` : "";

	return (
		<div className="space-y-6">
			<div className="space-y-3">
				<TombolKembali
					href={`/warga/${id}${q}`}
					label="Kembali ke Detail Warga"
				/>
				<div>
					<h1 className="font-semibold text-2xl">Edit Warga</h1>
					<p className="text-muted-foreground text-sm">
						Ubah data warga. Perubahan tersimpan langsung.
					</p>
				</div>
			</div>
			<WargaEditForm id={id} />
		</div>
	);
}
