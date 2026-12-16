import { redirect } from "next/navigation";
import { DonasiWargaDetail } from "@/components/donasi/donasi-warga-detail";
import { auth } from "@/lib/auth";

/**
 * /donasi-warga/[id] — rincian satu kegiatan untuk warga (§7). Bentuk respons
 * publik; jalur ini tidak pernah menerima email pemberi maupun data operasional.
 */
export default async function DonasiWargaDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	if (session.user.status !== "aktif") redirect("/dashboard");

	const { id } = await params;
	return (
		<div className="space-y-6">
			<DonasiWargaDetail id={id} />
		</div>
	);
}
